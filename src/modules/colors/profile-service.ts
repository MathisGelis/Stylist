import "server-only";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { ForbiddenError, NotFoundError } from "@/modules/garments/errors";
import { COLOR_FAMILY_HEX, type ColorFamily } from "@/modules/garments/constants";
import { imageFilePath } from "@/modules/images/service";
import { getLearning } from "@/modules/profile/signals";
import {
  COLOR_QUESTIONS, LIMITS, estimateFromAnswers, estimateFromMeasurements, estimateFromTraits, fuse, rankSeasons, traitsOf,
  type ColorAnswers, type Confidence, type Estimate, type Measurements, type Traits,
} from "./colorimetry";
import { classifyFamily } from "./families";
import { measurePhoto, FLAG_TEXT, type Points } from "./measure";
import { labToLch, hexToRgb, rgbToOklab, type Lab } from "./oklab";
import { SEASON_BY_KEY, isSeasonKey, type SeasonKey } from "./seasons";

type Stored = { points?: Points; flags?: string[]; skin?: unknown; hair?: unknown; eye?: unknown };

const answersSchema = z.record(z.string(), z.string()).superRefine((a, ctx) => {
  for (const [id, v] of Object.entries(a)) {
    const q = COLOR_QUESTIONS.find((x) => x.id === id);
    if (!q) ctx.addIssue({ code: "custom", message: `Question inconnue : ${id}` });
    else if (!q.options.some(([k]) => k === v)) ctx.addIssue({ code: "custom", message: `Réponse invalide : ${id}` });
  }
});

export async function getColorProfile(db: Db, userId: string) {
  return db.colorProfile.upsert({ where: { userId }, create: { userId, likedPalette: { add: [], remove: [] } }, update: {} });
}

function photoFromStored(m: unknown): { estimate: Estimate; flags: string[] } | null {
  const s = m as Stored | null;
  if (!s?.skin || !s.hair || !s.eye) return null;
  return { estimate: estimateFromMeasurements({ skin: s.skin, hair: s.hair, eye: s.eye } as Measurements), flags: s.flags ?? [] };
}

/** Recalcule la famille et la confiance à partir des réponses et des mesures enregistrées (sauf choix manuel). */
async function recompute(db: Db, userId: string) {
  const cp = await getColorProfile(db, userId);
  if (cp.source === "manual") return cp;
  const q = estimateFromAnswers((cp.answers ?? {}) as ColorAnswers);
  const photo = photoFromStored(cp.measurements);
  const f = fuse(q, photo);
  if (!f) return cp;
  const t = traitsOf(f);
  return db.colorProfile.update({
    where: { userId },
    data: {
      season: f.season, undertone: t.undertone, value: t.value, chroma: t.chroma, contrast: t.contrast,
      confidence: f.confidence, source: f.sources.length === 2 ? "photo+questionnaire" : f.sources[0],
    },
  });
}

export async function saveColorAnswers(db: Db, actorId: string, answers: unknown) {
  const parsed = answersSchema.parse(answers);
  const cp = await getColorProfile(db, actorId);
  // Répondre au questionnaire reprend la main sur un choix manuel précédent.
  await db.colorProfile.update({ where: { userId: actorId }, data: { answers: { ...((cp.answers ?? {}) as object), ...parsed }, ...(cp.source === "manual" ? { source: null } : {}) } });
  return recompute(db, actorId);
}

export async function savePhotoMeasurements(db: Db, actorId: string, imageId: string, points: Points) {
  const image = await db.image.findUnique({ where: { id: imageId } });
  if (!image) throw new NotFoundError("Photo introuvable.");
  if (image.ownerId !== actorId || image.kind !== "colorimetry") throw new ForbiddenError();
  const { measurements, flags } = await measurePhoto(imageFilePath("display", image.id, image.originalExt), points);
  const cp = await getColorProfile(db, actorId);
  await db.colorProfile.update({
    where: { userId: actorId },
    data: { photoImageId: imageId, measurements: { ...measurements, points, flags } as object, ...(cp.source === "manual" ? { source: null } : {}) },
  });
  const updated = await recompute(db, actorId);
  return { profile: updated, flags: flags.map((f) => FLAG_TEXT[f] ?? f) };
}

export async function setManualSeason(db: Db, actorId: string, input: { season: string } | { undertone: Traits["undertone"]; value: Traits["value"]; chroma: Traits["chroma"] }) {
  let season: SeasonKey;
  let traits: Traits;
  if ("season" in input) {
    if (!isSeasonKey(input.season)) throw new ForbiddenError("Famille inconnue.");
    season = input.season;
    const p = SEASON_BY_KEY[season].proto;
    traits = traitsOf({ ...p, contrast: 0.5 });
  } else {
    const est = estimateFromTraits(input);
    season = rankSeasons(est)[0]!.season;
    traits = { ...traitsOf(est), ...input };
  }
  await getColorProfile(db, actorId);
  return db.colorProfile.update({
    where: { userId: actorId },
    data: { season, undertone: traits.undertone, value: traits.value, chroma: traits.chroma, contrast: traits.contrast, confidence: "manual", source: "manual" },
  });
}

export async function resetColorProfile(db: Db, actorId: string) {
  await db.colorProfile.deleteMany({ where: { userId: actorId } });
}

export async function setRecommendedOverride(db: Db, actorId: string, hexes: string[] | null) {
  const list = hexes ? z.array(z.string().regex(/^#[0-9a-fA-F]{6}$/)).max(24).parse(hexes) : null;
  await getColorProfile(db, actorId);
  await db.colorProfile.update({ where: { userId: actorId }, data: { recommendedPalette: list ?? Prisma.JsonNull } });
}

export async function toggleLikedFamily(db: Db, actorId: string, family: string, liked: boolean) {
  if (!(family in COLOR_FAMILY_HEX)) throw new ForbiddenError("Couleur inconnue.");
  const cp = await getColorProfile(db, actorId);
  const cur = (cp.likedPalette ?? { add: [], remove: [] }) as { add: string[]; remove: string[] };
  const add = new Set(cur.add), remove = new Set(cur.remove);
  if (liked) { add.add(family); remove.delete(family); } else { remove.add(family); add.delete(family); }
  await db.colorProfile.update({ where: { userId: actorId }, data: { likedPalette: { add: [...add], remove: [...remove] } } });
}

// ───────────────────────────── Palettes et comparaison ─────────────────────────────
export type Swatch = { hex: string; name: string; family: ColorFamily };

export function paletteOf(cp: { season: string | null; recommendedPalette: unknown }): Swatch[] {
  const override = cp.recommendedPalette as string[] | null;
  const season = cp.season && isSeasonKey(cp.season) ? SEASON_BY_KEY[cp.season] : null;
  const colors: [string, string][] = override?.length ? override.map((h) => ["", h]) : season ? season.colors : [];
  return colors.map(([name, hex]) => ({ hex, name, family: classifyFamily(labToLch(rgbToOklab(hexToRgb(hex)))) }));
}

export type Comparison = { allies: ColorFamily[]; awayFromFace: ColorFamily[]; explore: { family: ColorFamily; inWardrobe: number }[] };

export function comparePalettes(liked: ColorFamily[], recommended: ColorFamily[], wardrobeCount: Record<string, number>): Comparison {
  const rec = new Set(recommended), lk = new Set(liked);
  const NEUTRAL = new Set<string>(["white", "black", "grey", "cream", "beige"]);
  return {
    allies: liked.filter((f) => rec.has(f)),
    awayFromFace: liked.filter((f) => !rec.has(f)),
    explore: [...rec]
      .filter((f) => !lk.has(f) && !NEUTRAL.has(f))
      .map((family) => ({ family, inWardrobe: wardrobeCount[family] ?? 0 }))
      .sort((a, b) => a.inWardrobe - b.inWardrobe),
  };
}

export async function likedFamilies(db: Db, userId: string): Promise<ColorFamily[]> {
  const [{ derived }, cp] = await Promise.all([getLearning(db, userId), getColorProfile(db, userId)]);
  const manual = (cp.likedPalette ?? { add: [], remove: [] }) as { add: string[]; remove: string[] };
  const learned = Object.entries(derived.scores.color_family ?? {}).filter(([, v]) => v >= 0.25).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  return [...new Set([...learned, ...manual.add])].filter((f) => !manual.remove.includes(f) && f in COLOR_FAMILY_HEX) as ColorFamily[];
}

export async function wardrobeFamilyCounts(db: Db, userId: string): Promise<Record<string, number>> {
  const rows = await db.garmentColor.findMany({ where: { rank: 0, garment: { ownerId: userId, archivedAt: null } }, select: { family: true } });
  const out: Record<string, number> = {};
  for (const r of rows) out[r.family] = (out[r.family] ?? 0) + 1;
  return out;
}

export async function getPalettes(db: Db, userId: string) {
  const [cp, liked, counts] = await Promise.all([getColorProfile(db, userId), likedFamilies(db, userId), wardrobeFamilyCounts(db, userId)]);
  const recommended = paletteOf(cp);
  const comparison = comparePalettes(liked, [...new Set(recommended.map((s) => s.family))], counts);
  const photo = photoFromStored(cp.measurements);
  return {
    profile: cp,
    season: cp.season && isSeasonKey(cp.season) ? SEASON_BY_KEY[cp.season] : null,
    confidence: (cp.confidence ?? null) as Confidence | "manual" | null,
    recommended,
    liked,
    comparison,
    photoFlags: (photo?.flags ?? []).map((f) => FLAG_TEXT[f] ?? f),
    limits: LIMITS,
    hasAnswers: Object.keys((cp.answers ?? {}) as object).length > 0,
  };
}

/** Palette pour le moteur de tenues (OKLab) et poids selon la confiance. Null sans colorimétrie. */
export async function palettesForEngine(db: Db, userId: string): Promise<{ colors: Lab[]; weight: number } | null> {
  const cp = await db.colorProfile.findUnique({ where: { userId } });
  if (!cp?.season && !cp?.recommendedPalette) return null;
  const sw = paletteOf(cp);
  if (sw.length === 0) return null;
  const weight = cp.confidence === "high" || cp.confidence === "manual" ? 1 : cp.confidence === "medium" ? 0.7 : 0.4;
  return { colors: sw.map((s) => rgbToOklab(hexToRgb(s.hex))), weight };
}
