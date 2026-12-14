import "server-only";
import type { Db } from "@/lib/db";
import { addDays } from "@/lib/dates";
import type { Occasion, Slot } from "@/modules/garments/constants";
import { ForbiddenError, NotFoundError } from "@/modules/garments/errors";
import { colorFamilyName, garmentTitle } from "@/modules/garments/labels";
import {
  ENGINE_VERSION, evaluateOutfit, explainOutfit, explainReason, generateOutfits, isNegative, outfitTitle, scoreOutfit, suggestSwaps,
  type EngineGarment, type OutfitItem, type ScoredOutfit, type StylingContext, type SwapSuggestion, type Weather,
} from "@/modules/styling";
import { recordDislike, recordLike, recordWorn, removeSignalsByRef } from "@/modules/profile/signals";
import { buildContext, listWearable, toEngineGarment } from "./context";
import { getOutfitRow, OUTFIT_INCLUDE, toView, type OutfitView } from "./views";

export type WeatherSnapshot = Weather & { summary?: string };

const REJECT_MEMORY_DAYS = 30;
export const DEFAULT_COUNT = 3;

// ───────────────────────────── Lecture ─────────────────────────────
async function requireOutfit(db: Db, actorId: string, id: string) {
  const o = await getOutfitRow(db, id);
  if (!o) throw new NotFoundError("Tenue introuvable.");
  if (o.userId !== actorId) throw new ForbiddenError("Cette tenue appartient à quelqu'un d'autre.");
  return o;
}

export async function getOutfit(db: Db, actorId: string, id: string): Promise<OutfitView | null> {
  const o = await getOutfitRow(db, id);
  return o && o.userId === actorId ? toView(o, actorId) : null;
}

// ───────────────────────────── Persistance ─────────────────────────────
function detailsOf(outfit: ScoredOutfit, ctx: StylingContext): string[] {
  const garments = new Map(ctx.garments.map((g) => [g.id, g]));
  const seen = new Set<string>();
  const out: string[] = [];
  for (const r of outfit.reasons) {
    if (Math.abs(r.impact) < 0.01 || seen.has(r.code)) continue;
    seen.add(r.code);
    out.push(`${isNegative(r.code) ? "À noter : " : ""}${explainReason(r, garments, ctx.occasion)}`.replace("À noter : À", "À noter : à"));
    if (out.length === 8) break;
  }
  return out;
}

function snapshotJson(w: WeatherSnapshot | null) {
  return w ? { feelsMin: w.feelsMin, feelsMax: w.feelsMax, rainProb: w.rainProb, wind: w.wind, summary: w.summary ?? null } : undefined;
}

export async function persistOutfit(
  db: Db, actorId: string, ctx: StylingContext, scored: ScoredOutfit, origin: "suggestion" | "manual" | "couple", weather: WeatherSnapshot | null,
  status: "proposed" | "saved" = "proposed",
) {
  return db.outfit.create({
    data: {
      userId: actorId,
      origin,
      forDate: ctx.date,
      occasion: ctx.occasion,
      title: outfitTitle(scored, ctx.garments),
      weather: snapshotJson(weather),
      score: scored.score,
      scoreBreakdown: {
        components: Object.fromEntries(Object.entries(scored.breakdown).map(([k, v]) => [k, v.score])),
        details: detailsOf(scored, ctx),
        issues: scored.issues,
        stretched: scored.stretched,
      },
      explanation: explainOutfit(scored, ctx),
      status,
      signature: scored.signature,
      engineVersion: ENGINE_VERSION,
      items: { create: scored.items.map((i, position) => ({ garmentId: i.garmentId, slot: i.slot, position })) },
    },
    include: OUTFIT_INCLUDE,
  });
}

/** Signatures déjà vues pour ce contexte, plus celles rejetées récemment (jamais reproposées pendant 30 jours). */
async function seenSignatures(db: Db, actorId: string, date: string, occasion: Occasion): Promise<string[]> {
  const since = new Date(Date.now() - REJECT_MEMORY_DAYS * 86_400_000);
  const [same, rejected] = await Promise.all([
    db.outfit.findMany({ where: { userId: actorId, forDate: date, occasion, origin: "suggestion" }, select: { signature: true } }),
    db.outfit.findMany({ where: { userId: actorId, feedback: { some: { userId: actorId, rating: -1, createdAt: { gte: since } } } }, select: { signature: true } }),
  ]);
  return [...new Set([...same, ...rejected].map((o) => o.signature))];
}

/** Signatures rejetées par la personne dans les 30 derniers jours : jamais reproposées, seule ou en duo. */
export async function rejectedSignatures(db: Db, userId: string): Promise<string[]> {
  const since = new Date(Date.now() - REJECT_MEMORY_DAYS * 86_400_000);
  const rows = await db.outfit.findMany({ where: { userId, feedback: { some: { userId, rating: -1, createdAt: { gte: since } } } }, select: { signature: true } });
  return [...new Set(rows.map((r) => r.signature))];
}

/** Pièces de la tenue de l'autre personne dans un duo : à ne pas reprendre. */
export async function partnerItemIds(db: Db, outfitId: string): Promise<Set<string>> {
  const pairing = await db.couplePairing.findFirst({ where: { OR: [{ outfitAId: outfitId }, { outfitBId: outfitId }] }, select: { outfitAId: true, outfitBId: true } });
  if (!pairing) return new Set();
  const other = pairing.outfitAId === outfitId ? pairing.outfitBId : pairing.outfitAId;
  return new Set((await db.outfitItem.findMany({ where: { outfitId: other }, select: { garmentId: true } })).map((i) => i.garmentId));
}

export type SuggestionsResult = {
  outfits: OutfitView[];
  missing: ("top_bottom" | "shoes")[];
  /** Le dressing ne contient aucune pièce portable. */
  empty: boolean;
  /** Plus aucune nouvelle proposition possible (« Autres idées » épuisé). */
  exhausted: boolean;
  /** Nombre de tenues créées par cet appel. */
  added: number;
};

/**
 * Tenues du jour pour une personne. Réutilise les tenues déjà générées pour ce contexte (date, occasion) tant que
 * leurs pièces sont encore portables ; complète sinon. `more` ajoute de nouvelles propositions.
 */
export async function getSuggestions(
  db: Db, actorId: string, input: { date: string; occasion: Occasion; weather: WeatherSnapshot | null; more?: boolean },
): Promise<SuggestionsResult> {
  const ctx = await buildContext(db, actorId, input);
  if (ctx.garments.length === 0) return { outfits: [], missing: [], empty: true, exhausted: false, added: 0 };

  const wearable = new Set(ctx.garments.map((g) => g.id));
  const existing = await db.outfit.findMany({
    where: { userId: actorId, forDate: input.date, occasion: input.occasion, origin: "suggestion", status: { not: "dismissed" } },
    include: OUTFIT_INCLUDE,
    orderBy: { createdAt: "asc" },
  });
  // Une tenue déjà portée reste visible ; les autres doivent n'utiliser que des pièces encore portables.
  const valid = existing.filter((o) => o.status === "worn" || o.items.every((i) => wearable.has(i.garmentId)));

  const wanted = input.more ? DEFAULT_COUNT : Math.max(0, DEFAULT_COUNT - valid.filter((o) => o.status !== "worn").length);
  let missing: SuggestionsResult["missing"] = [];
  let exhausted = false;
  const created: typeof existing = [];

  if (wanted > 0) {
    const gen = generateOutfits(
      { ...ctx, excludeSignatures: await seenSignatures(db, actorId, input.date, input.occasion) },
      { count: wanted },
    );
    missing = gen.missing;
    exhausted = gen.missing.length === 0 && gen.outfits.length === 0 && valid.length > 0;
    for (const scored of gen.outfits) created.push(await persistOutfit(db, actorId, ctx, scored, "suggestion", input.weather));
  }
  const all = [...valid, ...created];
  return { outfits: all.map((o) => toView(o, actorId)), missing: all.length === 0 ? missing : [], empty: false, exhausted, added: created.length };
}

// ───────────────────────────── Retours ─────────────────────────────
export const DISLIKE_REASONS = ["colors", "too_formal", "too_casual", "not_my_style", "uncomfortable", "a_piece"] as const;
export type DislikeReason = (typeof DISLIKE_REASONS)[number];

export async function likeOutfit(db: Db, actorId: string, id: string) {
  const o = await requireOutfit(db, actorId, id);
  await db.outfitFeedback.upsert({
    where: { outfitId_userId: { outfitId: id, userId: actorId } },
    create: { outfitId: id, userId: actorId, rating: 1, reasons: [] },
    update: { rating: 1, reasons: [] },
  });
  if (o.status === "dismissed") await db.outfit.update({ where: { id }, data: { status: "proposed" } });
  await recordLike(db, actorId, id);
}

export async function dislikeOutfit(db: Db, actorId: string, id: string, reasons: DislikeReason[] = []) {
  const o = await requireOutfit(db, actorId, id);
  if (o.status === "worn") throw new ForbiddenError("Une tenue portée ne peut pas être écartée.");
  await db.outfitFeedback.upsert({
    where: { outfitId_userId: { outfitId: id, userId: actorId } },
    create: { outfitId: id, userId: actorId, rating: -1, reasons },
    update: { rating: -1, reasons, createdAt: new Date() },
  });
  await db.outfit.update({ where: { id }, data: { status: "dismissed" } });
  await recordDislike(db, actorId, id, reasons);
  await db.couplePairing.updateMany({ where: { OR: [{ outfitAId: id }, { outfitBId: id }] }, data: { status: "dismissed" } });
}

export async function clearFeedback(db: Db, actorId: string, id: string) {
  await requireOutfit(db, actorId, id);
  await db.outfitFeedback.deleteMany({ where: { outfitId: id, userId: actorId } });
  await removeSignalsByRef(db, actorId, "outfit_feedback", id);
}

export async function toggleSaved(db: Db, actorId: string, id: string) {
  const o = await requireOutfit(db, actorId, id);
  if (o.status === "worn") return;
  await db.outfit.update({ where: { id }, data: { status: o.status === "saved" ? "proposed" : "saved" } });
}

// ───────────────────────────── Port ─────────────────────────────
async function recomputeWearStats(db: Db, garmentIds: string[]) {
  for (const garmentId of garmentIds) {
    const [count, last] = await Promise.all([
      db.wearLog.count({ where: { garmentId } }),
      db.wearLog.findFirst({ where: { garmentId }, orderBy: { wornOn: "desc" }, select: { wornOn: true } }),
    ]);
    await db.garment.update({ where: { id: garmentId }, data: { wearCount: count, lastWornOn: last?.wornOn ?? null } });
  }
}

/** Annule le port d'une tenue (jamais celui d'une autre personne). */
export async function undoWear(db: Db, actorId: string, id: string) {
  const o = await requireOutfit(db, actorId, id);
  if (o.status !== "worn") return;
  await db.wearLog.deleteMany({ where: { outfitId: id, userId: actorId } });
  await recomputeWearStats(db, o.items.map((i) => i.garmentId));
  await db.outfit.update({ where: { id }, data: { status: "proposed" } });
  await removeSignalsByRef(db, actorId, "outfit_worn", id);
}

/** « Je la porte » : journalise les pièces à la date de la tenue. Remplace une autre tenue portée le même jour. */
export async function wearOutfit(db: Db, actorId: string, id: string) {
  const o = await requireOutfit(db, actorId, id);
  if (o.status === "worn") return;

  const wearable = new Set((await listWearable(db, actorId, o.forDate)).map((g) => g.id));
  const blocked = o.items.filter((i) => !wearable.has(i.garmentId));
  if (blocked.length > 0) throw new ForbiddenError("Une des pièces n'est plus disponible : remplace-la d'abord.");

  const previous = await db.outfit.findMany({ where: { userId: actorId, forDate: o.forDate, status: "worn", id: { not: id } }, select: { id: true } });
  for (const p of previous) await undoWear(db, actorId, p.id);

  const garmentIds = o.items.map((i) => i.garmentId);
  await db.$transaction([
    ...garmentIds.map((garmentId) =>
      db.wearLog.upsert({
        where: { userId_garmentId_wornOn: { userId: actorId, garmentId, wornOn: o.forDate } },
        create: { userId: actorId, garmentId, outfitId: id, wornOn: o.forDate },
        update: { outfitId: id },
      }),
    ),
    db.outfit.update({ where: { id }, data: { status: "worn" } }),
  ]);
  await recomputeWearStats(db, garmentIds);
  await recordWorn(db, actorId, id);
}

// ───────────────────────────── Remplacement ─────────────────────────────
function ctxFromOutfit(base: StylingContext, o: { forDate: string; occasion: string; weather: unknown }): StylingContext {
  return { ...base, date: o.forDate, occasion: o.occasion as Occasion, weather: (o.weather as WeatherSnapshot | null) ?? base.weather };
}

export type SwapOption = SwapSuggestion & { title: string; imageId: string | null; reasonText: string | null };

export async function getSwapOptions(db: Db, actorId: string, outfitId: string, oldGarmentId: string, limit = 8): Promise<SwapOption[]> {
  const o = await requireOutfit(db, actorId, outfitId);
  const item = o.items.find((i) => i.garmentId === oldGarmentId);
  if (!item) throw new NotFoundError("Cette pièce ne fait pas partie de la tenue.");
  const base = await buildContext(db, actorId, { date: o.forDate, occasion: o.occasion as Occasion, weather: (o.weather as WeatherSnapshot | null) ?? null });
  const ctx = ctxFromOutfit(base, o);
  const current: OutfitItem[] = o.items.map((i) => ({ garmentId: i.garmentId, slot: i.slot as Slot }));
  // Les pièces de la tenue ne sont pas toutes « portables » si l'une vient d'être mise au lavage : on les réinjecte.
  const known = new Set(ctx.garments.map((g) => g.id));
  const missing = o.items.filter((i) => !known.has(i.garmentId));
  if (missing.length > 0) {
    const rows = await db.garment.findMany({ where: { id: { in: missing.map((m) => m.garmentId) } }, include: { colors: { orderBy: { rank: "asc" } }, seasons: true, styles: true } });
    for (const r of rows) {
      const eg = toEngineGarment(r);
      if (eg) ctx.garments.push(eg);
    }
  }
  const taken = await partnerItemIds(db, outfitId);
  const swaps = suggestSwaps(ctx, current, item.slot as Slot, limit + taken.size).filter((x) => !taken.has(x.garmentId)).slice(0, limit);
  const garments = new Map(ctx.garments.map((g) => [g.id, g]));
  const rows = await db.garment.findMany({
    where: { id: { in: swaps.map((s) => s.garmentId) } },
    include: { colors: { orderBy: { rank: "asc" }, take: 2 } },
  });
  const byId = new Map(rows.map((r) => [r.id, r]));
  return swaps.map((s) => {
    const row = byId.get(s.garmentId)!;
    return {
      ...s,
      title: garmentTitle(row),
      imageId: row.primaryImageId,
      reasonText: s.reason ? explainReason(s.reason, garments, ctx.occasion) : null,
    };
  });
}

export async function replaceItem(db: Db, actorId: string, outfitId: string, oldGarmentId: string, newGarmentId: string) {
  const o = await requireOutfit(db, actorId, outfitId);
  if (o.status === "worn") throw new ForbiddenError("Annule d'abord le port de cette tenue pour la modifier.");
  const item = o.items.find((i) => i.garmentId === oldGarmentId);
  if (!item) throw new NotFoundError("Cette pièce ne fait pas partie de la tenue.");

  const ctx = await buildContext(db, actorId, { date: o.forDate, occasion: o.occasion as Occasion, weather: (o.weather as WeatherSnapshot | null) ?? null });
  const next = ctx.garments.find((g) => g.id === newGarmentId);
  if (!next) throw new ForbiddenError("Cette pièce n'est pas disponible pour toi ce jour-là.");
  if (next.slot !== item.slot) throw new ForbiddenError("La pièce ne correspond pas à cet emplacement.");
  if ((await partnerItemIds(db, outfitId)).has(next.id)) throw new ForbiddenError("Cette pièce est déjà dans la tenue de l'autre personne.");

  const kept = o.items.filter((i) => i.garmentId !== oldGarmentId);
  const known = new Set(ctx.garments.map((g) => g.id));
  const keptEngine = kept.filter((i) => known.has(i.garmentId));
  if (keptEngine.length !== kept.length) throw new ForbiddenError("Une autre pièce de la tenue n'est plus disponible.");

  const items: OutfitItem[] = [...kept.map((i) => ({ garmentId: i.garmentId, slot: i.slot as Slot })), { garmentId: next.id, slot: next.slot }];
  const scored = scoreOutfit(ctx, items);
  const position = item.position;
  await db.$transaction([
    db.outfitItem.delete({ where: { outfitId_garmentId: { outfitId, garmentId: oldGarmentId } } }),
    db.outfitItem.create({ data: { outfitId, garmentId: next.id, slot: next.slot, position } }),
    db.outfit.update({
      where: { id: outfitId },
      data: {
        title: outfitTitle(scored, ctx.garments),
        score: scored.score,
        scoreBreakdown: {
          components: Object.fromEntries(Object.entries(scored.breakdown).map(([k, v]) => [k, v.score])),
          details: detailsOf(scored, ctx),
          issues: scored.issues,
          stretched: scored.stretched,
        },
        explanation: explainOutfit(scored, ctx),
        signature: scored.signature,
        engineVersion: ENGINE_VERSION,
      },
    }),
  ]);
}

// ───────────────────────────── Composition manuelle ─────────────────────────────
export type ManualEvaluation = {
  title: string;
  explanation: string;
  details: string[];
  issues: string[];
  stretched: boolean;
  score: number;
};

export async function evaluateManual(
  db: Db, actorId: string, input: { date: string; occasion: Occasion; weather: WeatherSnapshot | null; garmentIds: string[] },
): Promise<ManualEvaluation> {
  const ctx = await buildContext(db, actorId, input);
  const scored = evaluateOutfit(ctx, input.garmentIds);
  return {
    title: outfitTitle(scored, ctx.garments),
    explanation: explainOutfit(scored, ctx),
    details: detailsOf(scored, ctx),
    issues: scored.issues,
    stretched: scored.stretched,
    score: scored.score,
  };
}

export async function createManualOutfit(
  db: Db, actorId: string, input: { date: string; occasion: Occasion; weather: WeatherSnapshot | null; garmentIds: string[] },
): Promise<string> {
  const ctx = await buildContext(db, actorId, input);
  const scored = evaluateOutfit(ctx, input.garmentIds);
  if (scored.items.length < 2) throw new ForbiddenError("Choisis au moins deux pièces.");
  if (scored.issues.includes("UNKNOWN_GARMENT")) throw new ForbiddenError("Une pièce n'est pas disponible pour toi ce jour-là.");
  const created = await persistOutfit(db, actorId, ctx, scored, "manual", input.weather, "saved");
  return created.id;
}

// ───────────────────────────── Journal ─────────────────────────────
export type JournalFilter = "worn" | "liked" | "saved" | "dismissed" | "all";

export async function listJournal(db: Db, actorId: string, filter: JournalFilter, today: string): Promise<OutfitView[]> {
  const where =
    filter === "worn" ? { status: "worn" }
    : filter === "saved" ? { status: "saved" }
    : filter === "dismissed" ? { status: "dismissed" }
    : filter === "liked" ? { feedback: { some: { userId: actorId, rating: 1 } } }
    : { forDate: { lte: addDays(today, 3) } };
  const rows = await db.outfit.findMany({
    where: { userId: actorId, ...where },
    include: OUTFIT_INCLUDE,
    orderBy: [{ forDate: "desc" }, { createdAt: "desc" }],
    take: 300,
  });
  return rows.map((o) => toView(o, actorId));
}

/** « En novembre, tu as surtout porté du marine et du gris. » — null s'il n'y a pas assez de ports. */
export async function monthSummary(db: Db, actorId: string, month: string): Promise<string | null> {
  const logs = await db.wearLog.findMany({
    where: { userId: actorId, wornOn: { startsWith: month } },
    include: { garment: { include: { colors: { orderBy: { rank: "asc" }, take: 1 } } } },
  });
  if (logs.length < 6) return null;
  const counts = new Map<string, number>();
  for (const l of logs) {
    const fam = l.garment.colors[0]?.family;
    if (fam) counts.set(fam, (counts.get(fam) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([f]) => colorFamilyName(f)?.toLowerCase() ?? f);
  if (top.length === 0) return null;
  const monthName = new Intl.DateTimeFormat("fr-FR", { month: "long", timeZone: "UTC" }).format(new Date(`${month}-15T00:00:00Z`));
  const withArticle = (c: string) => (/^[aeiouyhéèêàâîôû]/i.test(c) ? `de l'${c}` : `du ${c}`);
  return `En ${monthName}, tu as surtout porté ${top.map(withArticle).join(" et ")}.`;
}

export type { EngineGarment };
