import { deltaE, rgbToOklab, hexToRgb } from "@/modules/colors/oklab";
import { COLOR_FAMILY_HEX, type ColorFamily, type Occasion } from "@/modules/garments/constants";
import {
  COLD_BELOW, OCCASION_RULES, RAIN_ABOVE, eligibleGarments, generateOutfits,
  type EngineGarment, type EngineProfile, type StylingContext, type Weather,
} from "@/modules/styling";
import { defaultWarmth, hypothetical, specKey, type PieceSpec } from "./spec";

export type SeasonName = "winter" | "spring" | "summer" | "autumn";
export type Slice = { occasion: Occasion; season: SeasonName; weight: number };
export type Context = Slice & { date: string; weather: Weather };

const SEASON_WEATHER: Record<SeasonName, { date: string; weather: Weather }> = {
  winter: { date: "01-15", weather: { feelsMin: 1, feelsMax: 7, rainProb: 40, wind: 15 } },
  spring: { date: "04-15", weather: { feelsMin: 8, feelsMax: 16, rainProb: 40, wind: 12 } },
  summer: { date: "07-15", weather: { feelsMin: 18, feelsMax: 28, rainProb: 15, wind: 8 } },
  autumn: { date: "10-15", weather: { feelsMin: 7, feelsMax: 14, rainProb: 50, wind: 12 } },
};
export const SEASON_NAMES: SeasonName[] = ["winter", "spring", "summer", "autumn"];

/** Occasions × saisons, avec la météo typique de chaque saison. */
export function buildContexts(occasions: Occasion[], year: number): Context[] {
  return occasions.flatMap((occasion, i) =>
    SEASON_NAMES.map((season) => ({
      occasion, season, weight: i === 0 ? 3 : i === 1 ? 2 : 1,
      date: `${year}-${SEASON_WEATHER[season].date}`, weather: SEASON_WEATHER[season].weather,
    })),
  );
}

const ctxOf = (c: Context, garments: EngineGarment[], profile: EngineProfile): StylingContext =>
  ({ date: c.date, occasion: c.occasion, weather: c.weather, profile, garments });

/** Nombre de tenues distinctes (non assouplies) que le dressing permet pour ce contexte, plafonné à 8. */
export function coverageOf(c: Context, garments: EngineGarment[], profile: EngineProfile): number {
  return generateOutfits(ctxOf(c, garments, profile), { count: 8 }).outfits.filter((o) => !o.stretched).length;
}

export type Bottleneck = "top_bottom" | "shoes" | "outer";

/** Emplacement qui limite le plus les tenues dans ce contexte (le moins de pièces utilisables). */
export function bottleneckOf(c: Context, garments: EngineGarment[], profile: EngineProfile): { slot: Bottleneck; count: number } {
  const pool = eligibleGarments(ctxOf(c, garments, profile), 0);
  const n = (slot: string) => pool.filter((g) => g.slot === slot).length;
  const needsOuter = c.weather.feelsMin < COLD_BELOW || c.weather.rainProb > RAIN_ABOVE;
  const counts: { slot: Bottleneck; count: number }[] = [
    { slot: "top_bottom", count: Math.max(n("onepiece"), Math.min(n("top"), n("bottom"))) },
    { slot: "shoes", count: n("shoes") },
  ];
  if (needsOuter) counts.push({ slot: "outer", count: n("outer") });
  return counts.sort((a, b) => a.count - b.count)[0]!;
}

export type Gap = { context: Context; count: number; bottleneck: Bottleneck; bottleneckCount: number };

export function findGaps(contexts: Context[], garments: EngineGarment[], profile: EngineProfile, limit = 6): { gaps: Gap[]; coverage: Map<Context, number>; improvable: Gap[] } {
  const coverage = new Map<Context, number>();
  const gaps: Gap[] = [];
  const improvable: Gap[] = [];
  for (const c of contexts) {
    const count = coverageOf(c, garments, profile);
    coverage.set(c, count);
    const b = bottleneckOf(c, garments, profile);
    const row = { context: c, count, bottleneck: b.slot, bottleneckCount: b.count };
    if (count <= 3) gaps.push(row);
    else if (count < 7) improvable.push(row); // pas un manque, mais de la marge pour plus de choix
  }
  gaps.sort((a, b) => b.context.weight * (4 - b.count) - a.context.weight * (4 - a.count));
  improvable.sort((a, b) => a.count - b.count || b.context.weight - a.context.weight);
  return { gaps: gaps.slice(0, limit), coverage, improvable: improvable.slice(0, 3) };
}

// ───────────────────────────── Candidats ─────────────────────────────
const NEUTRAL_POOL: ColorFamily[] = ["navy", "black", "grey", "camel", "white", "cream", "brown"];

function specsFor(gap: Gap, formality: number, existing: EngineGarment[]): { category: string; subcategory: string }[] {
  const { season } = gap.context;
  const cold = season === "winter" || season === "autumn";
  if (gap.bottleneck === "shoes") {
    if (formality >= 4) return [{ category: "shoes", subcategory: "loafers" }, { category: "shoes", subcategory: "derbies" }];
    if (cold) return [{ category: "shoes", subcategory: "ankle_boots" }, { category: "shoes", subcategory: "sneakers" }];
    return [{ category: "shoes", subcategory: "sneakers" }, { category: "shoes", subcategory: "loafers" }];
  }
  if (gap.bottleneck === "outer") {
    if (season === "winter") return [{ category: "outerwear", subcategory: "coat" }];
    return [{ category: "outerwear", subcategory: "trench" }, { category: "outerwear", subcategory: "jacket" }];
  }
  const tops = existing.filter((g) => g.slot === "top").length;
  const bottoms = existing.filter((g) => g.slot === "bottom").length;
  const needTop = tops <= bottoms;
  if (needTop) {
    if (cold) return [{ category: "top", subcategory: "sweater" }, { category: "top", subcategory: "shirt" }];
    return [{ category: "top", subcategory: formality >= 3 ? "shirt" : "tshirt" }, { category: "top", subcategory: "polo" }];
  }
  return formality >= 4
    ? [{ category: "bottom", subcategory: "trousers" }]
    : [{ category: "bottom", subcategory: "chinos" }, { category: "bottom", subcategory: "jeans" }];
}

export type Palettes = { liked: ColorFamily[]; avoided: string[]; recommended: ColorFamily[] };

export function candidateSpecs(gaps: Gap[], garments: EngineGarment[], palettes: Palettes, dismissed: ReadonlySet<string>, max = 12): PieceSpec[] {
  const colors = [...new Set<ColorFamily>([...NEUTRAL_POOL.filter((c) => !palettes.avoided.includes(c)), ...palettes.liked.slice(0, 3)])].slice(0, 6);
  const out = new Map<string, PieceSpec>();
  for (const gap of gaps.slice(0, 3)) {
    const [lo, hi] = OCCASION_RULES[gap.context.occasion].formality;
    const formality = Math.round((lo + hi) / 2);
    for (const base of specsFor(gap, formality, garments).slice(0, 2)) {
      for (const colorFamily of colors.slice(0, 5)) {
        const spec: PieceSpec = { ...base, colorFamily, formality, warmth: defaultWarmth(base.subcategory) };
        const key = specKey(spec);
        if (!dismissed.has(key) && !out.has(key)) out.set(key, spec);
      }
    }
  }
  return [...out.values()].slice(0, max);
}

// ───────────────────────────── Polyvalence ─────────────────────────────
export type VersatilityExample = { context: Slice; garmentIds: string[] };
export type Versatility = {
  score: number; // 0-100
  newOutfits: number;
  contextsImproved: number;
  contextsTotal: number;
  paletteCompat: number;
  examples: VersatilityExample[];
  duplicates: string[]; // ids de pièces proches déjà possédées
  computedAt: string;
};

export function paletteCompat(family: ColorFamily, p: Palettes): number {
  if (p.avoided.includes(family)) return 0;
  const neutral = NEUTRAL_POOL.includes(family);
  const liked = p.liked.includes(family), rec = p.recommended.includes(family);
  if (liked && rec) return 1;
  if (p.recommended.length === 0 && p.liked.length === 0) return neutral ? 0.7 : 0.5;
  if (neutral) return liked || rec ? 0.9 : 0.7;
  if (rec) return 0.8;
  if (liked) return 0.6;
  return 0.3;
}

export function findDuplicates(spec: PieceSpec, garments: EngineGarment[]): string[] {
  const hex = spec.colorHex ?? COLOR_FAMILY_HEX[spec.colorFamily];
  const lab = rgbToOklab(hexToRgb(hex));
  return garments
    .filter((g) => g.subcategory === spec.subcategory && Math.abs(g.formality - spec.formality) <= 1)
    .filter((g) => {
      const c = g.colors[0];
      return c ? deltaE(lab, { L: c.l, a: c.c * Math.cos((c.h * Math.PI) / 180), b: c.c * Math.sin((c.h * Math.PI) / 180) }) < 0.08 : false;
    })
    .map((g) => g.id);
}

/**
 * Score de polyvalence d'une pièce hypothétique : combien de tenues réelles elle ajoute au dressing existant,
 * dans combien de contextes, et sa cohérence avec les palettes. Justifié par des tenues concrètes.
 */
export function versatilityOf(
  spec: PieceSpec, garments: EngineGarment[], profile: EngineProfile, contexts: Context[], palettes: Palettes, today: string,
  before?: Map<Context, number>,
): Versatility {
  const h = hypothetical(spec, profile, today);
  const withH = [...garments, h];
  let gainTotal = 0, improved = 0;
  const examples: { gain: number; ex: VersatilityExample }[] = [];

  for (const c of contexts) {
    const b = before?.get(c) ?? coverageOf(c, garments, profile);
    const a = coverageOf(c, withH, profile);
    const gain = Math.max(0, a - b);
    gainTotal += gain;
    if (gain >= 2) improved++;
    if (gain > 0 || a > 0) {
      const locked = generateOutfits(ctxOf(c, withH, profile), { count: 3, locked: { [h.slot]: h.id } }).outfits.filter((o) => !o.stretched);
      for (const o of locked) examples.push({ gain, ex: { context: { occasion: c.occasion, season: c.season, weight: c.weight }, garmentIds: o.items.map((i) => i.garmentId) } });
    }
  }

  const C = Math.max(1, contexts.length);
  const compat = paletteCompat(h.colors[0]!.family as ColorFamily, palettes);
  const newNorm = Math.min(1, gainTotal / (4 * C));
  const score = Math.round(100 * (0.6 * newNorm + 0.3 * (improved / C) + 0.1 * compat));
  const best = examples.sort((x, y) => y.gain - x.gain).filter((e, i, arr) => arr.findIndex((o) => o.ex.garmentIds.join() === e.ex.garmentIds.join()) === i).slice(0, 4).map((e) => e.ex);

  return {
    score: Math.min(100, score), newOutfits: gainTotal, contextsImproved: improved, contextsTotal: C,
    paletteCompat: compat, examples: best, duplicates: findDuplicates(spec, garments), computedAt: new Date().toISOString(),
  };
}

// ───────────────────────────── Couleurs et redondances ─────────────────────────────
export function familyCounts(garments: EngineGarment[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const g of garments) {
    const f = g.colors[0]?.family;
    if (f) out[f] = (out[f] ?? 0) + 1;
  }
  return out;
}

/** Familles aimées ou recommandées mais quasi absentes du dressing (au plus une pièce). */
export function underrepresentedColors(garments: EngineGarment[], palettes: Palettes): { family: ColorFamily; count: number }[] {
  const counts = familyCounts(garments);
  const wanted = [...new Set<ColorFamily>([...palettes.liked, ...palettes.recommended])].filter((f) => !palettes.avoided.includes(f));
  return wanted.map((family) => ({ family, count: counts[family] ?? 0 })).filter((x) => x.count <= 1).sort((a, b) => a.count - b.count);
}

export type RedundancyGroup = { subcategory: string; family: string; garmentIds: string[]; neverWorn: number };

export function redundancies(garments: EngineGarment[], wearCount: Record<string, number>): RedundancyGroup[] {
  const groups: { subcategory: string; lab: { L: number; a: number; b: number }; family: string; formality: number; ids: string[] }[] = [];
  for (const g of garments) {
    const c = g.colors[0];
    if (!c || !g.subcategory) continue;
    const lab = { L: c.l, a: c.c * Math.cos((c.h * Math.PI) / 180), b: c.c * Math.sin((c.h * Math.PI) / 180) };
    const hit = groups.find((x) => x.subcategory === g.subcategory && Math.abs(x.formality - g.formality) <= 1 && deltaE(x.lab, lab) < 0.06);
    if (hit) hit.ids.push(g.id);
    else groups.push({ subcategory: g.subcategory, lab, family: c.family, formality: g.formality, ids: [g.id] });
  }
  return groups
    .map((x) => ({ subcategory: x.subcategory, family: x.family, garmentIds: x.ids, neverWorn: x.ids.filter((id) => (wearCount[id] ?? 0) === 0).length }))
    .filter((x) => x.garmentIds.length >= 3 || (x.garmentIds.length === 2 && x.neverWorn >= 1))
    .sort((a, b) => b.garmentIds.length - a.garmentIds.length);
}
