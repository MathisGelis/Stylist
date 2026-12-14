import type { Slot } from "@/modules/garments/constants";
import { BEAM_WIDTH, EXCLUDED_CATEGORIES, OCCASION_RULES, PER_SLOT } from "./constants";
import { daysBetween, seasonOf } from "./slots";
import { scoreOutfit, signatureOf, targetWarmth } from "./score";
import type { EngineGarment, OutfitItem, ScoredOutfit, StylingContext } from "./types";

export type GenerateOptions = { count?: number; locked?: Partial<Record<Slot, string>> };
export type GenerateResult = {
  outfits: ScoredOutfit[];
  /** Emplacements impossibles à remplir avec les pièces disponibles (ex. « shoes »). */
  missing: ("top_bottom" | "shoes")[];
};

const STRICT_SLOTS: Slot[] = ["top", "bottom", "onepiece"];

/** Pièces utilisables pour ce contexte. `widen` élargit la plage de formalité (repli quand rien ne convient). */
export function eligibleGarments(ctx: StylingContext, widen = 0): EngineGarment[] {
  const [lo, hi] = OCCASION_RULES[ctx.occasion].formality;
  const excluded = new Set(ctx.excludeGarmentIds ?? []);
  return ctx.garments.filter((g) => {
    if (excluded.has(g.id) || EXCLUDED_CATEGORIES.includes(g.category)) return false;
    if (g.subcategory && ctx.profile.neverWear.includes(g.subcategory)) return false;
    const tolerance = STRICT_SLOTS.includes(g.slot) ? widen : widen + 1;
    return g.formality >= lo - tolerance && g.formality <= hi + tolerance;
  });
}

/** Note rapide d'une pièce seule, pour limiter les candidats par emplacement. */
function pieceRating(g: EngineGarment, ctx: StylingContext): number {
  const [lo, hi] = OCCASION_RULES[ctx.occasion].formality;
  let s = 1 - Math.abs(g.formality - (lo + hi) / 2) / 3;
  const season = seasonOf(ctx.date);
  s += g.seasons.length === 0 || g.seasons.includes(season) ? 0.2 : -0.3;
  const dom = g.colors[0]?.family;
  if (dom && ctx.profile.likedColors.includes(dom)) s += 0.2;
  if (dom && ctx.profile.avoidedColors.includes(dom)) s -= 0.4;
  if (g.lastWornOn) {
    const days = daysBetween(g.lastWornOn, ctx.date);
    if (days >= 0 && days <= 3) s -= 0.5;
  }
  if (ctx.weather && (g.slot === "top" || g.slot === "bottom" || g.slot === "onepiece")) {
    const feels = ctx.weather.feelsMin * 0.6 + ctx.weather.feelsMax * 0.4;
    const ideal = Math.max(1, Math.min(5, targetWarmth(feels) / 2.5));
    s -= 0.1 * Math.abs(g.warmth - ideal);
  }
  if (g.favorite) s += 0.05;
  return s;
}

function topBySlot(garments: EngineGarment[], slot: Slot, ctx: StylingContext, n: number, locked?: string): EngineGarment[] {
  if (locked) return garments.filter((g) => g.id === locked);
  return garments
    .filter((g) => g.slot === slot)
    .map((g) => ({ g, s: pieceRating(g, ctx) }))
    .sort((a, b) => b.s - a.s || a.g.id.localeCompare(b.g.id))
    .slice(0, n)
    .map((x) => x.g);
}

type Cand = { items: OutfitItem[]; score: number };
const keyOf = (items: OutfitItem[]) => items.map((i) => i.garmentId).sort().join("+");
const hasSlot = (c: Cand, slot: Slot) => c.items.some((i) => i.slot === slot);

function missingSlots(garments: EngineGarment[], ctx: StylingContext): GenerateResult["missing"] {
  const usable = garments.filter((g) => !EXCLUDED_CATEGORIES.includes(g.category) && !(g.subcategory && ctx.profile.neverWear.includes(g.subcategory)));
  const has = (slot: Slot) => usable.some((g) => g.slot === slot);
  const out: GenerateResult["missing"] = [];
  if (!has("onepiece") && !(has("top") && has("bottom"))) out.push("top_bottom");
  if (!has("shoes")) out.push("shoes");
  return out;
}

function search(ctx: StylingContext, pool: EngineGarment[], widen: number, locked: GenerateOptions["locked"] = {}): ScoredOutfit[] {
  const opt = { stretched: widen > 0 };
  const partial = (items: OutfitItem[]) => scoreOutfit(ctx, items, { ...opt, partial: true }).score;
  const full = (items: OutfitItem[]) => scoreOutfit(ctx, items, opt).score;
  const keep = (cands: Cand[]) => {
    const seen = new Set<string>();
    return cands
      .sort((a, b) => b.score - a.score)
      .filter((c) => (seen.has(keyOf(c.items)) ? false : (seen.add(keyOf(c.items)), true)))
      .slice(0, BEAM_WIDTH);
  };
  const item = (g: EngineGarment): OutfitItem => ({ garmentId: g.id, slot: g.slot });

  // 1. Bases : bas ou pièce unique.
  let cands: Cand[] = [];
  for (const g of [...topBySlot(pool, "bottom", ctx, PER_SLOT, locked.bottom), ...topBySlot(pool, "onepiece", ctx, PER_SLOT, locked.onepiece)]) {
    const items = [item(g)];
    cands.push({ items, score: partial(items) });
  }
  if (locked.bottom && !cands.some((c) => hasSlot(c, "bottom"))) return [];
  cands = keep(cands);

  // 2. Hauts (pour les bases « bas »).
  const tops = topBySlot(pool, "top", ctx, PER_SLOT, locked.top);
  cands = keep(
    cands.flatMap((c) => {
      if (hasSlot(c, "onepiece")) return locked.top ? [] : [c];
      return tops.map((t) => {
        const items = [...c.items, item(t)];
        return { items, score: partial(items) };
      });
    }),
  );

  // 3. Chaussures (obligatoires).
  const shoes = topBySlot(pool, "shoes", ctx, PER_SLOT, locked.shoes);
  cands = keep(cands.flatMap((c) => shoes.map((s) => { const items = [...c.items, item(s)]; return { items, score: partial(items) }; })));

  // 4-5. Couches optionnelles, évaluées avec la météo.
  for (const slot of ["mid", "outer"] as const) {
    const options = topBySlot(pool, slot, ctx, 6, locked[slot]);
    cands = keep(
      cands.flatMap((c) => {
        const base: Cand = { items: c.items, score: full(c.items) };
        const withs = options.map((g) => { const items = [...c.items, item(g)]; return { items, score: full(items) }; });
        return locked[slot] ? withs : [base, ...withs];
      }),
    );
  }

  // 6. Accessoires : au plus deux, seulement s'ils améliorent le score.
  const accessories = topBySlot(pool, "accessory", ctx, 8, undefined);
  const finished = cands.map((c) => {
    let items = c.items;
    let score = full(items);
    const used = new Set<string>();
    for (let n = 0; n < 2; n++) {
      let best: { g: EngineGarment; score: number } | null = null;
      for (const a of accessories) {
        if (used.has(a.subcategory ?? a.id) || items.some((i) => i.garmentId === a.id)) continue;
        const s = full([...items, item(a)]);
        if (s > score + 0.005 && (!best || s > best.score)) best = { g: a, score: s };
      }
      if (!best) break;
      used.add(best.g.subcategory ?? best.g.id);
      items = [...items, item(best.g)];
      score = best.score;
    }
    return scoreOutfit(ctx, items, opt);
  });
  return finished;
}

const PRINCIPAL: Slot[] = ["top", "bottom", "onepiece", "shoes"];
const principalIds = (o: ScoredOutfit) => o.items.filter((i) => PRINCIPAL.includes(i.slot)).map((i) => i.garmentId);
const sharedCount = (a: ScoredOutfit, b: ScoredOutfit) => {
  const ids = new Set(principalIds(a));
  return principalIds(b).filter((id) => ids.has(id)).length;
};

/** Sélection MMR : bonnes tenues, mais différentes (au plus une pièce principale en commun). */
function diversify(sorted: ScoredOutfit[], count: number): ScoredOutfit[] {
  const chosen: ScoredOutfit[] = [];
  const LAMBDA = 0.7;
  const pool = [...sorted];
  while (chosen.length < count && pool.length > 0) {
    let bestIdx = -1;
    let bestVal = -Infinity;
    pool.forEach((c, i) => {
      if (chosen.some((o) => sharedCount(o, c) > 1)) return;
      const sim = chosen.length ? Math.max(...chosen.map((o) => sharedCount(o, c) / 3)) : 0;
      const val = LAMBDA * c.score - (1 - LAMBDA) * sim;
      if (val > bestVal) { bestVal = val; bestIdx = i; }
    });
    if (bestIdx === -1) break;
    chosen.push(pool.splice(bestIdx, 1)[0]!);
  }
  return chosen;
}

/** Génère les meilleures tenues. Les pièces viennent uniquement de `ctx.garments` (déjà disponibles et portables). */
export function generateOutfits(ctx: StylingContext, opts: GenerateOptions = {}): GenerateResult {
  const count = opts.count ?? 3;
  const missing = missingSlots(ctx.garments, ctx);
  if (missing.length > 0) return { outfits: [], missing };

  const exclude = new Set(ctx.excludeSignatures ?? []);
  for (let widen = 0; widen <= 2; widen++) {
    const pool = eligibleGarments(ctx, widen);
    const all = search(ctx, pool, widen, opts.locked);
    // Des tenues existent à ce niveau d'exigence : on n'assouplit pas la formalité si elles ont toutes été vues.
    if (all.length > 0) {
      const fresh = all.filter((o) => !exclude.has(o.signature)).sort((a, b) => b.score - a.score);
      return { outfits: diversify(fresh, count), missing: [] };
    }
  }
  return { outfits: [], missing: [] };
}

export { signatureOf };
