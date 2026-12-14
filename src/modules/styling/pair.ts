import { colorFamilyName } from "@/modules/garments/labels";
import { generateOutfits } from "./generate";
import type { EngineColor, EngineGarment, ScoredOutfit, StylingContext } from "./types";

/** Raison propre au duo : codes et paramètres, rendus en français selon qui regarde (voir `pair-explain.ts`). */
export type PairReasonCode =
  | "SHARED_BASE" | "ECHO" | "PAIR_NEUTRAL" | "CLASH" | "TOO_COLORFUL" | "UNIFORM"
  | "FORMALITY_ALIGNED" | "FORMALITY_GAP" | "SHARED_STYLE" | "STYLE_NEIGHBOURS";
export type PairReason = { code: PairReasonCode; params: Record<string, string | number>; impact: number };

export type PairScore = {
  /** Harmonie du duo seule, 0..1. */
  score: number;
  reasons: PairReason[];
  components: { color: number; formality: number; style: number };
};

export const PAIR_WEIGHTS = { a: 0.35, b: 0.35, pair: 0.3 } as const;
const COMPONENT_WEIGHTS = { color: 0.5, formality: 0.25, style: 0.25 } as const;

const clamp = (x: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x));
const hueDiff = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};
const label = (f: string) => (colorFamilyName(f) ?? f).toLowerCase();

/** Familles de styles voisines : deux styles d'un même groupe « se répondent ». */
const STYLE_GROUPS: string[][] = [
  ["minimalist", "classic", "elegant", "workwear", "preppy"],
  ["casual", "streetwear", "sporty", "preppy"],
  ["romantic", "boho", "elegant"],
  ["rock", "streetwear", "avantgarde"],
  ["avantgarde", "minimalist"],
];
const neighbours = (x: string, y: string) => STYLE_GROUPS.some((g) => g.includes(x) && g.includes(y));

type Dom = { garmentId: string; slot: string; subcategory: string | null; color: EngineColor; styles: string[]; formality: number };

function dominants(o: ScoredOutfit, garments: Map<string, EngineGarment>): Dom[] {
  return o.items.flatMap((i) => {
    const g = garments.get(i.garmentId);
    const color = g?.colors[0];
    return g && color && i.slot !== "accessory" ? [{ garmentId: g.id, slot: i.slot, subcategory: g.subcategory, color, styles: g.styles, formality: g.formality }] : [];
  });
}

const CORE = new Set(["top", "bottom", "onepiece", "shoes"]);
const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : 0);

/**
 * Harmonie de deux tenues portées ensemble : couleurs (base commune, échos, chocs), écart d'habillé, styles voisins.
 * Pas de vêtements identiques recherchés : un duo n'est pas un uniforme.
 */
export function scorePair(a: ScoredOutfit, b: ScoredOutfit, garments: Map<string, EngineGarment>): PairScore {
  const da = dominants(a, garments), db = dominants(b, garments);
  const reasons: PairReason[] = [];
  const R = (code: PairReasonCode, impact: number, params: Record<string, string | number> = {}) => reasons.push({ code, params, impact });

  // ── Couleurs
  let color = 0;
  const neutralsA = new Set(da.filter((d) => d.color.isNeutral).map((d) => d.color.family));
  const neutralsB = new Set(db.filter((d) => d.color.isNeutral).map((d) => d.color.family));
  const shared = [...neutralsA].find((f) => neutralsB.has(f));
  if (shared) { color += 0.5; R("SHARED_BASE", 0.5, { color: label(shared) }); }

  const accents = (ds: Dom[], side: "a" | "b") => ds.filter((d) => !d.color.isNeutral).map((d) => ({ ...d, side }));
  const accA = accents(da, "a"), accB = accents(db, "b");
  if (accA.length === 0 && accB.length === 0) { color += 0.3; R("PAIR_NEUTRAL", 0.3); }

  let echoed = false, clashed = false;
  for (const x of accA) for (const y of accB) {
    const d = hueDiff(x.color.h, y.color.h);
    if (!echoed && d <= 35) { echoed = true; color += 0.6; R("ECHO", 0.6, { c1: label(x.color.family), s1: "a", c2: label(y.color.family), s2: "b" }); }
    else if (!clashed && d >= 60 && d < 150 && Math.min(x.color.c, y.color.c) > 0.12) { clashed = true; color -= 0.5; R("CLASH", -0.5, { c1: label(x.color.family), s1: "a", c2: label(y.color.family), s2: "b" }); }
  }
  const clusters: number[] = [];
  for (const d of [...accA, ...accB]) if (!clusters.some((h) => hueDiff(h, d.color.h) < 25)) clusters.push(d.color.h);
  if (clusters.length >= 3) { color -= 0.4; R("TOO_COLORFUL", -0.4, { count: clusters.length }); }

  // Uniforme : même type de pièce de la même couleur, à la même place.
  const coreA = da.filter((d) => CORE.has(d.slot)), coreB = db.filter((d) => CORE.has(d.slot));
  const twins = coreA.filter((x) => coreB.some((y) => y.slot === x.slot && y.color.family === x.color.family && y.subcategory === x.subcategory)).length;
  const sameFamilySlots = coreA.filter((x) => coreB.some((y) => y.slot === x.slot && y.color.family === x.color.family)).length;
  if (twins >= 1 && sameFamilySlots >= 2) { color -= 0.9; R("UNIFORM", -0.9); }
  else if (twins >= 2) { color -= 0.3; R("UNIFORM", -0.3); }

  // ── Habillé
  const fa = mean(coreA.map((d) => d.formality)), fb = mean(coreB.map((d) => d.formality));
  const gap = Math.abs(fa - fb);
  let formality = 0;
  if (gap <= 0.7) { formality = 0.6; R("FORMALITY_ALIGNED", 0.6); }
  else if (gap <= 1.2) formality = 0.2;
  else if (gap > 1.5) { formality = -0.5; R("FORMALITY_GAP", -0.5, { gap: Math.round(gap * 10) / 10 }); }

  // ── Styles
  const sa = new Set(da.flatMap((d) => d.styles)), sb = new Set(db.flatMap((d) => d.styles));
  let style = 0;
  const common = [...sa].find((s) => sb.has(s));
  if (common) { style = 1; R("SHARED_STYLE", 0.5, { style: common }); }
  else {
    const pair = [...sa].flatMap((x) => [...sb].map((y) => [x, y] as const)).find(([x, y]) => neighbours(x, y));
    if (pair) { style = 0.6; R("STYLE_NEIGHBOURS", 0.3, { s1: pair[0], s2: pair[1] }); }
  }

  color = clamp(color);
  const raw = COMPONENT_WEIGHTS.color * color + COMPONENT_WEIGHTS.formality * formality + COMPONENT_WEIGHTS.style * style;
  reasons.sort((x, y) => Math.abs(y.impact) - Math.abs(x.impact));
  return { score: clamp((raw + 1) / 2, 0, 1), reasons, components: { color, formality, style } };
}

export type PairCandidate = { a: ScoredOutfit; b: ScoredOutfit; pair: PairScore; total: number };

export const pairTotal = (a: ScoredOutfit, b: ScoredOutfit, pair: PairScore) => PAIR_WEIGHTS.a * a.score + PAIR_WEIGHTS.b * b.score + PAIR_WEIGHTS.pair * pair.score;

const PRINCIPAL = new Set(["top", "bottom", "onepiece", "shoes"]);
const principal = (o: ScoredOutfit) => o.items.filter((i) => PRINCIPAL.has(i.slot)).map((i) => i.garmentId);
const shares = (x: ScoredOutfit, y: ScoredOutfit) => principal(x).filter((id) => principal(y).includes(id)).length;

function rank(pairs: [ScoredOutfit, ScoredOutfit][], garments: Map<string, EngineGarment>, count: number, excludeKeys: ReadonlySet<string>): PairCandidate[] {
  const seen = new Set<string>();
  const all: PairCandidate[] = [];
  for (const [a, b] of pairs) {
    const key = `${a.signature}|${b.signature}`;
    if (seen.has(key) || excludeKeys.has(key)) continue;
    seen.add(key);
    const idsA = new Set(a.items.map((i) => i.garmentId));
    if (b.items.some((i) => idsA.has(i.garmentId))) continue; // une pièce ne peut être portée que par une personne
    const pair = scorePair(a, b, garments);
    all.push({ a, b, pair, total: pairTotal(a, b, pair) });
  }
  all.sort((x, y) => y.total - x.total);
  const chosen: PairCandidate[] = [];
  for (const c of all) {
    // Les duos retenus se distinguent : chaque côté change d'au moins deux pièces principales.
    if (chosen.some((o) => shares(o.a, c.a) > 1 || shares(o.b, c.b) > 1)) continue;
    chosen.push(c);
    if (chosen.length === count) break;
  }
  return chosen;
}

/** Forme les meilleurs duos à partir de listes de tenues déjà générées (pièces partagées jamais des deux côtés). */
export function pairOutfits(candidatesA: ScoredOutfit[], candidatesB: ScoredOutfit[], garments: Map<string, EngineGarment>, count = 3, excludeKeys: ReadonlySet<string> = new Set()): PairCandidate[] {
  return rank(candidatesA.flatMap((a) => candidatesB.map((b) => [a, b] as [ScoredOutfit, ScoredOutfit])), garments, count, excludeKeys);
}

export type DuoResult = { pairs: PairCandidate[]; missingA: string[]; missingB: string[] };

const withExcluded = (ctx: StylingContext, ids: string[]): StylingContext => ({ ...ctx, excludeGarmentIds: [...(ctx.excludeGarmentIds ?? []), ...ids] });

/**
 * Génère les duos : chaque personne est notée avec SON profil. Pour chaque bonne tenue d'un côté, on cherche les meilleures
 * tenues de l'autre sans les pièces déjà prises (une pièce partagée ne sert qu'à une personne).
 */
export function generateDuos(ctxA: StylingContext, ctxB: StylingContext, garments: Map<string, EngineGarment>, opts: { count?: number; excludeKeys?: ReadonlySet<string> } = {}): DuoResult {
  const baseA = generateOutfits(ctxA, { count: 10 });
  const baseB = generateOutfits(ctxB, { count: 10 });
  if (baseA.outfits.length === 0 || baseB.outfits.length === 0) {
    return { pairs: [], missingA: baseA.outfits.length === 0 ? (baseA.missing.length ? baseA.missing : ["none"]) : [], missingB: baseB.outfits.length === 0 ? (baseB.missing.length ? baseB.missing : ["none"]) : [] };
  }
  const idsOf = (o: ScoredOutfit) => o.items.map((i) => i.garmentId);
  const candidates: [ScoredOutfit, ScoredOutfit][] = [];
  for (const a of baseA.outfits) {
    for (const b of generateOutfits(withExcluded(ctxB, idsOf(a)), { count: 3 }).outfits) candidates.push([a, b]);
  }
  for (const b of baseB.outfits) {
    for (const a of generateOutfits(withExcluded(ctxA, idsOf(b)), { count: 3 }).outfits) candidates.push([a, b]);
  }
  return { pairs: rank(candidates, garments, opts.count ?? 3, opts.excludeKeys ?? new Set()), missingA: [], missingB: [] };
}

export const pairKeyOf = (a: ScoredOutfit, b: ScoredOutfit) => `${a.signature}|${b.signature}`;
