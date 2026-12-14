import "server-only";
import type { Db } from "@/lib/db";
import { colorNameToFamily } from "@/modules/colors/names";
import { deriveProfile, type Derived } from "./derive";
import { outfitFeatures } from "./features";
import { getStyleProfile } from "./service";
import type { Answers } from "./questionnaire";

type NewSignal = { source: string; dimension: string; key: string; weight: number; refType?: string; refId?: string };

/** Toute écriture de signal concerne l'acteur : `userId` n'est jamais fourni par le client. */
export async function addSignals(db: Db, actorId: string, rows: NewSignal[]) {
  if (rows.length === 0) return;
  await db.styleSignal.createMany({ data: rows.map((r) => ({ ...r, userId: actorId })) });
}

export async function removeSignalsByRef(db: Db, actorId: string, refType: string, refId: string) {
  await db.styleSignal.deleteMany({ where: { userId: actorId, refType, refId } });
}

// ───────────────────────────── Questionnaire ─────────────────────────────
export function questionnaireSignals(answers: Answers): NewSignal[] {
  const rows: NewSignal[] = [];
  const add = (dimension: string, key: string, weight: number) => rows.push({ source: "questionnaire", dimension, key, weight });
  const arr = (v: unknown) => (Array.isArray(v) ? (v as string[]) : []);
  for (const s of arr(answers.styleWords)) add("style", s, 3);
  for (const c of arr(answers.likedColors)) add("color_family", c, 1.5);
  for (const c of arr(answers.avoidedColors)) add("color_family", c, -3);
  for (const k of ["fitTop", "fitBottom"] as const) {
    const v = answers[k];
    if (typeof v === "string" && v && v !== "any") add("fit", v, 2);
  }
  const patterns = answers.patterns;
  if (patterns === "none") { add("pattern", "bold", -2); add("pattern", "medium", -1); }
  else if (patterns === "subtle") { add("pattern", "medium", 0.5); add("pattern", "bold", -1); }
  else if (patterns === "bold") { add("pattern", "bold", 1); }
  return rows;
}

/** (Ré)émet les signaux du questionnaire : remplace les précédents. */
export async function syncQuestionnaireSignals(db: Db, actorId: string, answers?: Answers) {
  const a = answers ?? (await getStyleProfile(db, actorId)).answers;
  await db.styleSignal.deleteMany({ where: { userId: actorId, source: "questionnaire" } });
  await addSignals(db, actorId, questionnaireSignals(a));
}

// ───────────────────────────── Tenues ─────────────────────────────
async function featuresOf(db: Db, outfitId: string) {
  const items = await db.outfitItem.findMany({
    where: { outfitId },
    include: { garment: { include: { styles: true, colors: { orderBy: { rank: "asc" }, take: 1 } } } },
  });
  return outfitFeatures(items.map((i) => ({ id: i.garmentId, slot: i.slot, styles: i.garment.styles.map((s) => s.value), family: i.garment.colors[0]?.family ?? null })));
}

function rowsFor(f: Awaited<ReturnType<typeof featuresOf>>, source: string, refType: string, refId: string, w: { style: number; colorPair: number; garmentPair: number }): NewSignal[] {
  const ref = { source, refType, refId };
  return [
    ...f.styles.map((key) => ({ ...ref, dimension: "style", key, weight: w.style })),
    ...f.colorPairs.map((key) => ({ ...ref, dimension: "color_pair", key, weight: w.colorPair })),
    ...f.garmentPairs.map((key) => ({ ...ref, dimension: "garment_pair", key, weight: w.garmentPair })),
  ].filter((r) => r.weight !== 0);
}

export async function recordLike(db: Db, actorId: string, outfitId: string) {
  await removeSignalsByRef(db, actorId, "outfit_feedback", outfitId);
  const f = await featuresOf(db, outfitId);
  await addSignals(db, actorId, rowsFor(f, "outfit_like", "outfit_feedback", outfitId, { style: 1, colorPair: 1, garmentPair: 1 }));
}

/** Un refus est ciblé quand une raison est donnée ; sans raison, il pèse moitié moins sur chaque dimension. */
export async function recordDislike(db: Db, actorId: string, outfitId: string, reasons: string[]) {
  await removeSignalsByRef(db, actorId, "outfit_feedback", outfitId);
  const f = await featuresOf(db, outfitId);
  const w = { style: 0, colorPair: 0, garmentPair: 0 };
  const rows: NewSignal[] = [];
  if (reasons.length === 0) Object.assign(w, { style: -0.5, colorPair: -0.5, garmentPair: -0.5 });
  if (reasons.includes("colors")) w.colorPair = -1;
  if (reasons.includes("not_my_style")) w.style = -1;
  if (reasons.includes("a_piece")) w.garmentPair = -1;
  rows.push(...rowsFor(f, "outfit_dislike", "outfit_feedback", outfitId, w));
  if (reasons.includes("too_formal")) rows.push({ source: "outfit_dislike", dimension: "formality", key: "down", weight: 1, refType: "outfit_feedback", refId: outfitId });
  if (reasons.includes("too_casual")) rows.push({ source: "outfit_dislike", dimension: "formality", key: "up", weight: 1, refType: "outfit_feedback", refId: outfitId });
  await addSignals(db, actorId, rows);
}

export async function recordWorn(db: Db, actorId: string, outfitId: string) {
  await removeSignalsByRef(db, actorId, "outfit_worn", outfitId);
  const f = await featuresOf(db, outfitId);
  await addSignals(db, actorId, rowsFor(f, "outfit_worn", "outfit_worn", outfitId, { style: 2, colorPair: 2, garmentPair: 2 }));
}

// ───────────────────────────── Inspirations ─────────────────────────────
/** Signaux d'une inspiration : poids modéré (0,5 par étiquette). À rappeler après correction des étiquettes. */
export async function recordInspiration(db: Db, actorId: string, inspirationId: string) {
  await removeSignalsByRef(db, actorId, "inspiration", inspirationId);
  const tags = await db.inspirationTag.findMany({ where: { inspirationId } });
  const rows: NewSignal[] = [];
  for (const t of tags) {
    const base = { source: "inspiration", refType: "inspiration", refId: inspirationId, weight: 0.5 };
    if (t.dimension === "style") rows.push({ ...base, dimension: "style", key: t.key });
    else if (t.dimension === "fit") rows.push({ ...base, dimension: "fit", key: t.key });
    else if (t.dimension === "color") {
      const family = colorNameToFamily(t.key);
      if (family) rows.push({ ...base, dimension: "color_family", key: family });
    }
  }
  await addSignals(db, actorId, rows);
}

// ───────────────────────────── Lecture ─────────────────────────────
export type Pinned = { ignored?: string[]; dismissedSuggestions?: string[]; usageOff?: boolean };

export async function getPinned(db: Db, userId: string): Promise<Pinned> {
  const p = await db.styleProfile.findUnique({ where: { userId }, select: { pinned: true } });
  return (p?.pinned ?? {}) as Pinned;
}

export async function setPinned(db: Db, userId: string, patch: Partial<Pinned>) {
  const current = await getPinned(db, userId);
  await getStyleProfile(db, userId);
  await db.styleProfile.update({ where: { userId }, data: { pinned: { ...current, ...patch } } });
}

/** Profil appris d'une personne. Recalculé à la lecture (quelques milliers de lignes au plus). */
export async function getLearning(db: Db, userId: string, now = new Date()): Promise<{ derived: Derived; ignored: Set<string> }> {
  const style = await getStyleProfile(db, userId);
  // Profils créés avant le Lot 3 : on déduit les signaux du questionnaire déjà rempli.
  if (Object.keys(style.answers).length > 0 && (await db.styleSignal.count({ where: { userId, source: "questionnaire" } })) === 0) {
    await syncQuestionnaireSignals(db, userId, style.answers);
  }
  const [signals, pinned] = await Promise.all([db.styleSignal.findMany({ where: { userId } }), getPinned(db, userId)]);
  const ignored = new Set(pinned.ignored ?? []);
  return { derived: deriveProfile(signals, now, ignored), ignored };
}

