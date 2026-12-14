import "server-only";
import { z } from "zod";
import type { Db } from "@/lib/db";
import { Prisma } from "@/generated/prisma/client";
import { aiProvider } from "@/modules/ai";
import type { AiProvider } from "@/modules/ai/provider";
import { extractColors } from "@/modules/colors/extract";
import { hexToRgb, labToLch, rgbToOklab } from "@/modules/colors/oklab";
import { getPalettes } from "@/modules/colors/profile-service";
import {
  CATEGORIES, COLOR_FAMILIES, COLOR_FAMILY_HEX, OCCASIONS, SUBCATEGORIES, type Category, type ColorFamily, type Occasion,
} from "@/modules/garments/constants";
import { ForbiddenError, NotFoundError } from "@/modules/garments/errors";
import { garmentTitle } from "@/modules/garments/labels";
import { toEngineGarment } from "@/modules/outfits/context";
import { imageFilePath, storeImage } from "@/modules/images/service";
import { enqueue } from "@/modules/jobs/service";
import { buildEngineProfile } from "@/modules/profile/engine-profile";
import { getStyleProfile } from "@/modules/profile/service";
import { getPinned, setPinned } from "@/modules/profile/signals";
import type { EngineGarment, EngineProfile } from "@/modules/styling";
import {
  buildContexts, candidateSpecs, findGaps, redundancies, underrepresentedColors, versatilityOf,
  type Bottleneck, type Palettes, type SeasonName, type Versatility,
} from "./analysis";
import { defaultWarmth, specKey, specTitle, type PieceSpec } from "./spec";

// ───────────────────────────── Dressing de la personne ─────────────────────────────
type PieceInfo = { id: string; title: string; imageId: string | null; wearCount: number };

/** Toutes les pièces de la personne (possédées ou partagées), même temporairement indisponibles. */
async function loadWardrobe(db: Db, userId: string) {
  const rows = await db.garment.findMany({
    where: { archivedAt: null, category: { not: null }, status: { in: ["to_review", "ready"] }, wearers: { some: { userId } } },
    include: { colors: { orderBy: { rank: "asc" } }, seasons: true, styles: true },
  });
  const garments: EngineGarment[] = [];
  const info = new Map<string, PieceInfo>();
  for (const r of rows) {
    const eg = toEngineGarment(r);
    if (!eg) continue;
    garments.push(eg);
    info.set(r.id, { id: r.id, title: garmentTitle(r), imageId: r.primaryImageId, wearCount: r.wearCount });
  }
  return { garments, info };
}

async function palettesOf(db: Db, userId: string, profile: EngineProfile): Promise<Palettes> {
  const p = await getPalettes(db, userId);
  return { liked: p.liked, avoided: profile.avoidedColors, recommended: [...new Set(p.recommended.map((s) => s.family))] };
}

async function usualOccasions(db: Db, userId: string): Promise<Occasion[]> {
  const { answers } = await getStyleProfile(db, userId);
  const chosen = (Array.isArray(answers.occasions) ? (answers.occasions as string[]) : []).filter((o): o is Occasion => o in OCCASIONS);
  const list = chosen.length > 0 ? chosen : (["everyday", "work", "dinner"] as Occasion[]);
  return list.slice(0, 2);
}

// ───────────────────────────── Vues ─────────────────────────────
export type GapView = { occasion: Occasion; season: SeasonName; count: number; bottleneck: Bottleneck };
export type ExampleView = { occasion: Occasion; season: SeasonName; items: { garmentId: string | null; title: string; imageId: string | null }[] };
export type SuggestionView = {
  key: string;
  spec: PieceSpec;
  title: string;
  versatility: Versatility;
  forGap: GapView | null;
  examples: ExampleView[];
};
export type Insights = {
  enough: boolean;
  count: number;
  gaps: GapView[];
  suggestions: SuggestionView[];
  underColors: { family: ColorFamily; count: number }[];
  redundancies: { subcategory: string; family: string; neverWorn: number; items: PieceInfo[] }[];
  computedAt: string;
};

export const MIN_PIECES_FOR_ADVICE = 10;

function resolveExamples(v: Versatility, spec: PieceSpec, info: Map<string, PieceInfo>): ExampleView[] {
  const hypId = `hyp:${specKey(spec)}`;
  return v.examples.map((ex) => ({
    occasion: ex.context.occasion,
    season: ex.context.season,
    items: ex.garmentIds.map((id) => (id === hypId ? { garmentId: null, title: specTitle(spec), imageId: null } : { garmentId: id, title: info.get(id)?.title ?? "Pièce", imageId: info.get(id)?.imageId ?? null })),
  }));
}

const cache = new Map<string, { at: number; value: Insights }>();
const CACHE_MS = 10 * 60 * 1000;

export function clearInsightsCache() { cache.clear(); }

export async function getInsights(db: Db, userId: string, today: string): Promise<Insights> {
  const { garments, info } = await loadWardrobe(db, userId);
  const pinned = await getPinned(db, userId);
  const dismissed = pinned.dismissedSuggestions ?? [];
  const fingerprint = `${userId}|${today}|${garments.map((g) => `${g.id}:${g.lastWornOn}`).sort().join(",")}|${dismissed.join(",")}`;
  const hit = cache.get(fingerprint);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.value;

  const computedAt = new Date().toISOString();
  if (garments.length < MIN_PIECES_FOR_ADVICE) {
    return { enough: false, count: garments.length, gaps: [], suggestions: [], underColors: [], redundancies: [], computedAt };
  }

  const profile = await buildEngineProfile(db, userId);
  const palettes = await palettesOf(db, userId, profile);
  const occasions = await usualOccasions(db, userId);
  const contexts = buildContexts(occasions, Number(today.slice(0, 4)));
  const { gaps, coverage, improvable } = findGaps(contexts, garments, profile);
  // Sans vrai manque, on cherche où le dressing offre le moins de choix.
  const drivers = gaps.length > 0 ? gaps : improvable;

  const specs = candidateSpecs(drivers, garments, palettes, new Set(dismissed));
  // Évalue sur les contextes les plus pauvres d'abord (6 au plus), pour rester rapide.
  const focus = [...new Set([...drivers.map((x) => x.context), ...contexts])].slice(0, 6);
  const scored = specs.map((spec) => ({ spec, v: versatilityOf(spec, garments, profile, focus, palettes, today, coverage) }))
    .filter((x) => x.v.newOutfits > 0)
    .sort((a, b) => b.v.score - a.v.score);

  // Au plus deux suggestions par type de pièce, pour varier.
  const perSub = new Map<string, number>();
  const picked = scored.filter((x) => {
    const n = perSub.get(x.spec.subcategory) ?? 0;
    perSub.set(x.spec.subcategory, n + 1);
    return n < 2;
  }).slice(0, 5);

  const gapView = (g: (typeof gaps)[number]): GapView => ({ occasion: g.context.occasion, season: g.context.season, count: g.count, bottleneck: g.bottleneck });
  const suggestions: SuggestionView[] = picked.map(({ spec, v }) => {
    const slotFor = spec.category === "shoes" ? "shoes" : spec.category === "outerwear" ? "outer" : "top_bottom";
    const g = drivers.find((x) => x.bottleneck === slotFor);
    return { key: specKey(spec), spec, title: specTitle(spec), versatility: v, forGap: g ? gapView(g) : null, examples: resolveExamples(v, spec, info) };
  });

  const wear = Object.fromEntries([...info.values()].map((i) => [i.id, i.wearCount]));
  const value: Insights = {
    enough: true,
    count: garments.length,
    gaps: gaps.map(gapView),
    suggestions,
    underColors: underrepresentedColors(garments, palettes).slice(0, 4),
    redundancies: redundancies(garments, wear).slice(0, 3).map((r) => ({ subcategory: r.subcategory, family: r.family, neverWorn: r.neverWorn, items: r.garmentIds.map((id) => info.get(id)!).filter(Boolean) })),
    computedAt,
  };
  cache.set(fingerprint, { at: Date.now(), value });
  return value;
}

export async function dismissSuggestion(db: Db, userId: string, key: string) {
  const pinned = await getPinned(db, userId);
  await setPinned(db, userId, { dismissedSuggestions: [...new Set([...(pinned.dismissedSuggestions ?? []), z.string().max(80).parse(key)])] });
}

// ───────────────────────────── Envies ─────────────────────────────
export const WISH_STATUSES = ["idea", "wanted", "bought", "dropped"] as const;
export type WishStatus = (typeof WISH_STATUSES)[number];

const specSchema = z.object({
  category: z.enum(Object.keys(CATEGORIES) as [Category, ...Category[]]),
  subcategory: z.string(),
  colorFamily: z.enum(Object.keys(COLOR_FAMILIES) as [ColorFamily, ...ColorFamily[]]),
  colorHex: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullish(),
  formality: z.number().int().min(1).max(5),
  warmth: z.number().int().min(1).max(5).optional(),
}).refine((s) => s.subcategory in SUBCATEGORIES[s.category], { message: "Type incompatible avec la catégorie." });

export type WishInput = z.input<typeof specSchema> & { origin?: "gap_suggestion" | "manual" | "evaluation"; status?: WishStatus; versatility?: Versatility };

export async function createWishlistItem(db: Db, actorId: string, input: WishInput) {
  const spec = specSchema.parse(input);
  return db.wishlistItem.create({
    data: {
      userId: actorId, title: specTitle(spec), category: spec.category, subcategory: spec.subcategory,
      colorFamily: spec.colorFamily, colorHex: spec.colorHex ?? null, formality: spec.formality, warmth: spec.warmth ?? defaultWarmth(spec.subcategory),
      origin: input.origin ?? "manual", status: input.status ?? "idea", versatility: (input.versatility as object | undefined) ?? Prisma.JsonNull, analysisStatus: "none",
    },
  });
}

async function requireItem(db: Db, actorId: string, id: string) {
  const item = await db.wishlistItem.findUnique({ where: { id } });
  if (!item) throw new NotFoundError("Envie introuvable.");
  if (item.userId !== actorId) throw new ForbiddenError("Cette envie appartient à quelqu'un d'autre.");
  return item;
}

export async function getWishlistItem(db: Db, actorId: string, id: string) {
  const item = await db.wishlistItem.findUnique({ where: { id } });
  return item && item.userId === actorId ? item : null;
}

export async function listWishlist(db: Db, actorId: string) {
  return db.wishlistItem.findMany({ where: { userId: actorId }, orderBy: { updatedAt: "desc" } });
}

export async function setWishStatus(db: Db, actorId: string, id: string, status: WishStatus) {
  const item = await requireItem(db, actorId, id);
  if (item.status === "bought") throw new ForbiddenError("Cette pièce est déjà dans ton dressing.");
  if (status === "bought") throw new ForbiddenError("Utilise « Je l'ai achetée ».");
  await db.wishlistItem.update({ where: { id }, data: { status } });
}

/** Met à jour la description (pièce évaluée à la main) ; invalide l'ancien score. */
export async function updateWishlistSpec(db: Db, actorId: string, id: string, input: z.input<typeof specSchema>) {
  await requireItem(db, actorId, id);
  const spec = specSchema.parse(input);
  await db.wishlistItem.update({
    where: { id },
    data: { title: specTitle(spec), category: spec.category, subcategory: spec.subcategory, colorFamily: spec.colorFamily, colorHex: spec.colorHex ?? null, formality: spec.formality, warmth: spec.warmth ?? defaultWarmth(spec.subcategory), versatility: Prisma.JsonNull },
  });
}

export function specOfItem(item: { category: string | null; subcategory: string | null; colorFamily: string | null; colorHex: string | null; formality: number | null; warmth: number | null }): PieceSpec | null {
  if (!item.category || !item.subcategory || !item.colorFamily) return null;
  return {
    category: item.category, subcategory: item.subcategory, colorFamily: item.colorFamily as ColorFamily, colorHex: item.colorHex,
    formality: item.formality ?? 3, warmth: item.warmth ?? defaultWarmth(item.subcategory),
  };
}

export type EvaluatedItem = { versatility: Versatility; examples: ExampleView[]; duplicates: PieceInfo[] };

/** Calcule (et enregistre) le score de polyvalence d'une envie par rapport au dressing actuel. */
export async function evaluateWishlistItem(db: Db, actorId: string, id: string, today: string): Promise<EvaluatedItem | null> {
  const item = await requireItem(db, actorId, id);
  const spec = specOfItem(item);
  if (!spec) return null;
  const { garments, info } = await loadWardrobe(db, actorId);
  const profile = await buildEngineProfile(db, actorId);
  const palettes = await palettesOf(db, actorId, profile);
  const contexts = buildContexts(await usualOccasions(db, actorId), Number(today.slice(0, 4)));
  const v = versatilityOf(spec, garments, profile, contexts, palettes, today);
  await db.wishlistItem.update({ where: { id }, data: { versatility: v as object } });
  return { versatility: v, examples: resolveExamples(v, spec, info), duplicates: v.duplicates.map((d) => info.get(d)!).filter(Boolean) };
}

// ───────────────────────────── Évaluer une photo ─────────────────────────────
export async function createEvaluationFromPhoto(db: Db, actorId: string, buffer: Buffer, root?: string) {
  const image = await storeImage(db, { buffer, ownerId: actorId, kind: "candidate" }, root);
  const item = await db.wishlistItem.create({
    data: { userId: actorId, title: "Pièce à évaluer", origin: "evaluation", status: "idea", imageId: image.id, analysisStatus: "pending" },
  });
  await enqueue(db, { userId: actorId, type: "candidate_analysis", payload: { wishlistItemId: item.id } });
  return item;
}

/** Gestionnaire du job `candidate_analysis` : remplit la description à partir de la photo (estimation). */
export async function runCandidateAnalysis(
  db: Db, payload: { wishlistItemId: string }, opts: { provider?: AiProvider; root?: string; finalAttempt?: boolean } = {},
) {
  const item = await db.wishlistItem.findUnique({ where: { id: payload.wishlistItemId } });
  if (!item || !item.imageId) return { skipped: true };
  const image = await db.image.findUnique({ where: { id: item.imageId } });
  if (!image) return { skipped: true };
  try {
    const path = imageFilePath("ai", image.id, image.originalExt, opts.root);
    const measuredColors = await extractColors(path);
    const { result } = await (opts.provider ?? aiProvider()).analyzeGarment({ imagePath: path, measuredColors });
    const category = result.category in CATEGORIES ? (result.category as Category) : null;
    const sub = category && result.subcategory in SUBCATEGORIES[category] ? result.subcategory : null;
    const dominant = measuredColors[0];
    const family = (dominant?.family ?? "grey") as ColorFamily;
    await db.wishlistItem.update({
      where: { id: item.id },
      data: {
        category, subcategory: sub, colorHex: dominant?.hex ?? null, colorFamily: family,
        formality: result.formality, warmth: result.warmth,
        title: category && sub ? specTitle({ category, subcategory: sub, colorFamily: family }) : "Pièce à évaluer",
        attributes: { pattern: result.pattern, fit: result.fit, styles: result.styles, seasons: result.seasons, materialEstimate: result.material_estimate, confidence: result.confidence },
        analysisStatus: "done",
      },
    });
    return { wishlistItemId: item.id };
  } catch (e) {
    if (opts.finalAttempt) await db.wishlistItem.update({ where: { id: item.id }, data: { analysisStatus: "failed" } });
    throw e;
  }
}

// ───────────────────────────── Achat ─────────────────────────────
function lchOf(hex: string) {
  const { l, c, h } = labToLch(rgbToOklab(hexToRgb(hex)));
  return { l, c, h };
}

/** « Je l'ai achetée » : crée la pièce du dressing avec les caractéristiques connues (à vérifier), et reprend la photo. */
export async function markBought(db: Db, actorId: string, id: string): Promise<string> {
  const item = await requireItem(db, actorId, id);
  if (item.status === "bought" && item.boughtGarmentId) return item.boughtGarmentId;
  const spec = specOfItem(item);
  if (!spec) throw new ForbiddenError("Complète d'abord la description (type et couleur).");

  const estimated = item.origin === "evaluation";
  const src = estimated ? "ai" : "user";
  const family = spec.colorFamily;
  const hex = spec.colorHex ?? COLOR_FAMILY_HEX[family];
  const garment = await db.$transaction(async (tx) => {
    const g = await tx.garment.create({
      data: {
        ownerId: actorId, category: spec.category, subcategory: spec.subcategory, formality: spec.formality, warmth: spec.warmth,
        status: "to_review", fieldSources: { category: src, subcategory: src, formality: src, warmth: src, colors: src },
        wearers: { create: { userId: actorId } },
        colors: { create: { hex: hex.toUpperCase(), ...lchOf(hex), family, isNeutral: ["white", "cream", "beige", "grey", "black", "navy", "camel", "brown", "khaki"].includes(family), proportion: 1, rank: 0 } },
        acquiredOn: new Date().toISOString().slice(0, 10),
      },
    });
    if (item.imageId) {
      await tx.image.update({ where: { id: item.imageId }, data: { garmentId: g.id, kind: "garment" } });
      await tx.garment.update({ where: { id: g.id }, data: { primaryImageId: item.imageId } });
    }
    await tx.wishlistItem.update({ where: { id }, data: { status: "bought", boughtGarmentId: g.id } });
    return g;
  });
  clearInsightsCache();
  return garment.id;
}

export async function deleteWishlistItem(db: Db, actorId: string, id: string) {
  await requireItem(db, actorId, id);
  await db.wishlistItem.delete({ where: { id } });
}
