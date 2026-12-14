import "server-only";
import type { Db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { ForbiddenError, NotFoundError } from "@/modules/garments/errors";
import type { Occasion, Slot } from "@/modules/garments/constants";
import { buildContext } from "@/modules/outfits/context";
import { persistOutfit, rejectedSignatures, type WeatherSnapshot } from "@/modules/outfits/service";
import { OUTFIT_INCLUDE, toView, type OutfitView } from "@/modules/outfits/views";
import { getOtherUser } from "@/modules/users/service";
import {
  explainPair, generateDuos, pairKeyOf, pairTitle, pairTotal, scoreOutfit, scorePair,
  type EngineGarment, type PairReason, type StylingContext,
} from "@/modules/styling";

const REJECT_MEMORY_DAYS = 30;
const DEFAULT_COUNT = 3;

const PAIRING_INCLUDE = {
  outfitA: { include: OUTFIT_INCLUDE },
  outfitB: { include: OUTFIT_INCLUDE },
  feedback: true,
} satisfies Prisma.CouplePairingInclude;
type PairingRow = Prisma.CouplePairingGetPayload<{ include: typeof PAIRING_INCLUDE }>;

export type PairingView = {
  id: string;
  status: string;
  forDate: string;
  occasion: string;
  title: string;
  explanation: string;
  /** Ma tenue (celle que je porte) et celle de l'autre personne. */
  mine: OutfitView;
  partner: OutfitView;
  partnerName: string;
  myRating: number | null;
  createdByMe: boolean;
};

function toPairingView(p: PairingRow, actorId: string, names: { a: string; b: string }): PairingView {
  const iAmA = p.userAId === actorId;
  const reasons = ((p.pairBreakdown ?? {}) as { reasons?: PairReason[] }).reasons ?? [];
  const view = { viewer: iAmA ? ("a" as const) : ("b" as const), nameA: names.a, nameB: names.b };
  return {
    id: p.id,
    status: p.status,
    forDate: p.forDate,
    occasion: p.occasion,
    title: pairTitle(reasons, view),
    explanation: explainPair(reasons, view),
    mine: toView(iAmA ? p.outfitA : p.outfitB, actorId),
    partner: toView(iAmA ? p.outfitB : p.outfitA, actorId),
    partnerName: iAmA ? names.b : names.a,
    myRating: p.feedback.find((f) => f.userId === actorId)?.rating ?? null,
    createdByMe: p.createdById === actorId,
  };
}

async function namesOf(db: Db, p: { userAId: string; userBId: string }) {
  const users = await db.user.findMany({ where: { id: { in: [p.userAId, p.userBId] } }, select: { id: true, name: true } });
  const name = (id: string) => users.find((u) => u.id === id)?.name ?? "?";
  return { a: name(p.userAId), b: name(p.userBId) };
}

// ───────────────────────────── Lecture ─────────────────────────────
export async function getPairing(db: Db, actorId: string, id: string): Promise<PairingView | null> {
  const p = await db.couplePairing.findUnique({ where: { id }, include: PAIRING_INCLUDE });
  if (!p || (p.userAId !== actorId && p.userBId !== actorId)) return null;
  return toPairingView(p, actorId, await namesOf(db, p));
}

/** Duos proposés par l'autre personne et pas encore regardés (pas d'avis donné). */
export async function incomingPairings(db: Db, actorId: string, date: string) {
  const rows = await db.couplePairing.findMany({
    where: { forDate: date, status: "proposed", createdById: { not: actorId }, OR: [{ userAId: actorId }, { userBId: actorId }], feedback: { none: { userId: actorId } } },
    include: { feedback: true }, orderBy: { createdAt: "desc" }, take: 3,
  });
  if (rows.length === 0) return [];
  const names = await namesOf(db, rows[0]!);
  return rows.map((r) => ({ id: r.id, occasion: r.occasion, fromName: r.createdById === r.userAId ? names.a : names.b }));
}

// ───────────────────────────── Génération ─────────────────────────────
export type DuosResult =
  | { state: "no_partner" }
  | { state: "empty"; partnerName: string; missingMe: string[]; missingPartner: string[] }
  | { state: "ok"; partnerName: string; pairings: PairingView[]; exhausted: boolean; added: number };

const unionGarments = (a: StylingContext, b: StylingContext): Map<string, EngineGarment> => new Map([...a.garments, ...b.garments].map((g) => [g.id, g]));

/**
 * Duos du jour : chacun est noté avec SON profil (celui de l'autre ne sert qu'à calculer sa tenue, jamais affiché).
 * Réutilise les duos existants de ce contexte tant que leurs pièces restent portables.
 */
export async function getDuos(
  db: Db, actorId: string, input: { date: string; occasion: Occasion; weather: WeatherSnapshot | null; more?: boolean },
): Promise<DuosResult> {
  const other = await getOtherUser(db, actorId);
  if (!other) return { state: "no_partner" };
  const me = await db.user.findUniqueOrThrow({ where: { id: actorId }, select: { name: true } });

  const base = { date: input.date, occasion: input.occasion, weather: input.weather };
  const [ctxA, ctxB] = await Promise.all([buildContext(db, actorId, base), buildContext(db, other.id, base)]);
  const idsA = new Set(ctxA.garments.map((g) => g.id)), idsB = new Set(ctxB.garments.map((g) => g.id));

  const existing = await db.couplePairing.findMany({
    where: { OR: [{ userAId: actorId, userBId: other.id }, { userAId: other.id, userBId: actorId }] },
    include: PAIRING_INCLUDE, orderBy: { createdAt: "asc" },
  });
  const oriented = (p: PairingRow) => (p.userAId === actorId ? `${p.outfitA.signature}|${p.outfitB.signature}` : `${p.outfitB.signature}|${p.outfitA.signature}`);
  const sameContext = existing.filter((p) => p.forDate === input.date && p.occasion === input.occasion && p.status !== "dismissed");
  // Valide : chaque tenue n'utilise que des pièces encore portables par son propriétaire (ou déjà portée).
  const usable = (o: PairingRow["outfitA"], ids: Set<string>) => o.status === "worn" || o.items.every((i) => ids.has(i.garmentId));
  const valid = sameContext.filter((p) => usable(p.outfitA, p.userAId === actorId ? idsA : idsB) && usable(p.outfitB, p.userBId === actorId ? idsA : idsB));

  const since = Date.now() - REJECT_MEMORY_DAYS * 86_400_000;
  const excludeKeys = new Set(existing.filter((p) => p.forDate === input.date && p.occasion === input.occasion || (p.status === "dismissed" && p.createdAt.getTime() >= since)).map(oriented));
  // Première visite du contexte : on propose jusqu'à trois duos ; ensuite seulement sur demande (« autre paire »).
  const wanted = input.more || valid.length === 0 ? DEFAULT_COUNT : 0;

  const created: PairingRow[] = [];
  let missingMe: string[] = [], missingPartner: string[] = [];
  if (wanted > 0) {
    const [rejA, rejB] = await Promise.all([rejectedSignatures(db, actorId), rejectedSignatures(db, other.id)]);
    const res = generateDuos({ ...ctxA, excludeSignatures: rejA }, { ...ctxB, excludeSignatures: rejB }, unionGarments(ctxA, ctxB), { count: wanted, excludeKeys });
    missingMe = res.missingA;
    missingPartner = res.missingB;
    for (const c of res.pairs) {
      const [oa, ob] = [await persistOutfit(db, actorId, ctxA, c.a, "couple", input.weather), await persistOutfit(db, other.id, ctxB, c.b, "couple", input.weather)];
      const row = await db.couplePairing.create({
        data: {
          createdById: actorId, userAId: actorId, userBId: other.id, outfitAId: oa.id, outfitBId: ob.id,
          forDate: input.date, occasion: input.occasion, pairScore: c.total,
          pairBreakdown: { reasons: c.pair.reasons, pairScore: c.pair.score, a: c.a.score, b: c.b.score } as object,
        },
        include: PAIRING_INCLUDE,
      });
      created.push(row);
    }
  }
  const all = [...valid, ...created];
  const names = { a: me.name, b: other.name };
  if (all.length === 0) return { state: "empty", partnerName: other.name, missingMe, missingPartner };
  // Les noms sont toujours (A = créateur) : on les recalcule par duo pour respecter l'orientation.
  const views = await Promise.all(all.map(async (p) => toPairingView(p, actorId, p.userAId === actorId ? names : { a: other.name, b: me.name })));
  return { state: "ok", partnerName: other.name, pairings: views, exhausted: input.more === true && created.length === 0, added: created.length };
}

// ───────────────────────────── Avis et statut ─────────────────────────────
async function requireParticipant(db: Db, actorId: string, id: string) {
  const p = await db.couplePairing.findUnique({ where: { id } });
  if (!p) throw new NotFoundError("Duo introuvable.");
  if (p.userAId !== actorId && p.userBId !== actorId) throw new ForbiddenError("Ce duo ne te concerne pas.");
  return p;
}

/** Avis sur le duo : enregistré séparément, il n'alimente le profil de personne. */
export async function ratePairing(db: Db, actorId: string, id: string, rating: 1 | -1 | 0) {
  const p = await requireParticipant(db, actorId, id);
  if (rating === 0) {
    await db.pairFeedback.deleteMany({ where: { pairingId: id, userId: actorId } });
    return;
  }
  await db.pairFeedback.upsert({
    where: { pairingId_userId: { pairingId: id, userId: actorId } },
    create: { pairingId: id, userId: actorId, rating }, update: { rating, createdAt: new Date() },
  });
  if (rating === -1) await db.couplePairing.update({ where: { id: p.id }, data: { status: "dismissed" } });
  else if (p.status === "dismissed") await db.couplePairing.update({ where: { id: p.id }, data: { status: "proposed" } });
}

export async function togglePairingSaved(db: Db, actorId: string, id: string) {
  const p = await requireParticipant(db, actorId, id);
  await db.couplePairing.update({ where: { id }, data: { status: p.status === "saved" ? "proposed" : "saved" } });
}

// ───────────────────────────── Mise à jour après un remplacement ─────────────────────────────
/** Recalcule la note et les raisons d'un duo après qu'une des deux tenues a changé. Sans effet si la tenue n'est pas dans un duo. */
export async function refreshPairingForOutfit(db: Db, outfitId: string): Promise<void> {
  const p = await db.couplePairing.findFirst({ where: { OR: [{ outfitAId: outfitId }, { outfitBId: outfitId }] }, include: PAIRING_INCLUDE });
  if (!p) return;
  const weather = (p.outfitA.weather as WeatherSnapshot | null) ?? null;
  const base = { date: p.forDate, occasion: p.occasion as Occasion, weather };
  const [ctxA, ctxB] = await Promise.all([buildContext(db, p.userAId, base), buildContext(db, p.userBId, base)]);
  const items = (o: PairingRow["outfitA"]) => o.items.map((i) => ({ garmentId: i.garmentId, slot: i.slot as Slot }));
  // Les pièces déjà portées ou indisponibles ne sont plus dans `garments` : on les réinjecte pour garder le calcul cohérent.
  const known = new Map([...ctxA.garments, ...ctxB.garments].map((g) => [g.id, g]));
  const sa = scoreOutfit(ctxA, items(p.outfitA)), sb = scoreOutfit(ctxB, items(p.outfitB));
  const pair = scorePair(sa, sb, known);
  await db.couplePairing.update({
    where: { id: p.id },
    data: { pairScore: pairTotal(sa, sb, pair), pairBreakdown: { reasons: pair.reasons, pairScore: pair.score, a: sa.score, b: sb.score } as object },
  });
}

export { pairKeyOf };
