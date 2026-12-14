import { colorFamilyName } from "@/modules/garments/labels";
import type { Slot } from "@/modules/garments/constants";
import {
  COLD_BELOW, MIN_AGE_RARELY_WORN_DAYS, OCCASION_RULES, RAIN_ABOVE, RARELY_WORN_DAYS, SLOT_ORDER, WEIGHTS, type ComponentName,
} from "./constants";
import { daysBetween, seasonOf } from "./slots";
import { pairKey } from "./pairs";
import { deltaE } from "@/modules/colors/oklab";
import type { Breakdown, EngineColor, EngineGarment, OutfitItem, Reason, ReasonCode, ScoredOutfit, StylingContext } from "./types";

const clamp = (x: number, lo = -1, hi = 1) => Math.max(lo, Math.min(hi, x));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const r = (code: ReasonCode, value: number, params: Record<string, string | number> = {}) => ({ code, params, value });

type Part = { score: number; reasons: ReturnType<typeof r>[] };
type Piece = EngineGarment;

const hueDiff = (a: number, b: number) => {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
};
const fam = (f: string) => colorFamilyName(f) ?? f;

/** Couleurs dominantes d'une pièce : la première, et la deuxième si elle pèse. */
function dominantColors(g: Piece): EngineColor[] {
  const out: EngineColor[] = [];
  const first = g.colors[0];
  if (first) out.push(first);
  const second = g.colors[1];
  if (second && second.proportion > 0.3 && second.family !== first?.family) out.push(second);
  return out;
}

const isMain = (g: Piece) => g.slot !== "accessory";

// ───────────────────────────── Couleurs ─────────────────────────────
function colorHarmony(pieces: Piece[]): Part {
  const colors = pieces.filter(isMain).flatMap(dominantColors);
  if (colors.length === 0) return { score: 0, reasons: [] };

  const chromatic: EngineColor[] = [];
  for (const c of colors.filter((x) => !x.isNeutral)) {
    if (!chromatic.some((k) => hueDiff(k.h, c.h) < 25)) chromatic.push(c);
  }
  const neutralsPresent = colors.some((c) => c.isNeutral);
  const families = new Set(colors.map((c) => c.family));
  const reasons: Part["reasons"] = [];
  let score: number;

  if (chromatic.length === 0) {
    score = 0.7;
    reasons.push(r("NEUTRAL_PALETTE", 0.7));
  } else if (chromatic.length === 1) {
    const accent = chromatic[0]!;
    if (neutralsPresent) {
      score = 0.85;
      reasons.push(r("NEUTRAL_BASE_WITH_ACCENT", 0.85, { accent: fam(accent.family) }));
    } else {
      score = 0.6;
      reasons.push(r("MONOCHROME", 0.6, { color: fam(accent.family) }));
    }
  } else if (chromatic.length === 2) {
    const [a, b] = chromatic as [EngineColor, EngineColor];
    const d = hueDiff(a.h, b.h);
    if (d <= 40) {
      score = 0.6;
      reasons.push(r("ANALOGOUS_COLORS", 0.6, { a: fam(a.family), b: fam(b.family) }));
    } else if (d >= 150) {
      const vivid = Math.min(a.c, b.c) > 0.12;
      score = vivid ? -0.2 : 0.25;
      reasons.push(vivid ? r("COLOR_CLASH", -0.2, { a: fam(a.family), b: fam(b.family) }) : r("COMPLEMENTARY_COLORS", 0.25, { a: fam(a.family), b: fam(b.family) }));
    } else {
      score = -0.3;
      reasons.push(r("COLOR_CLASH", -0.3, { a: fam(a.family), b: fam(b.family) }));
    }
  } else {
    score = -0.6;
    reasons.push(r("TOO_MANY_COLORS", -0.6, { count: chromatic.length }));
  }

  if (families.has("black") && families.has("navy")) {
    score -= 0.25;
    reasons.push(r("BLACK_NAVY", -0.25));
  }
  return { score: clamp(score), reasons };
}

// ───────────────────────────── Motifs ─────────────────────────────
const BOLD = new Set(["print", "floral", "animal", "plaid"]);
const MEDIUM = new Set(["stripes", "checks", "dots"]);

function patternBalance(pieces: Piece[]): Part {
  const main = pieces.filter(isMain);
  const bold = main.filter((g) => g.pattern && BOLD.has(g.pattern));
  const medium = main.filter((g) => g.pattern && MEDIUM.has(g.pattern));
  const weight = bold.length * 1.5 + medium.length;
  if (weight === 0) return { score: 0.2, reasons: [] };
  if (weight <= 1.5) return { score: 0.4, reasons: [r("SINGLE_PATTERN_FOCUS", 0.4, { garmentId: (bold[0] ?? medium[0])!.id })] };
  if (weight <= 2.5) return { score: -0.2, reasons: [r("PATTERN_OVERLOAD", -0.2)] };
  return { score: -0.8, reasons: [r("PATTERN_OVERLOAD", -0.8)] };
}

// ───────────────────────────── Formalité ─────────────────────────────
function formality(pieces: Piece[], ctx: StylingContext, stretched: boolean): Part {
  const core = pieces.filter((g) => g.slot !== "accessory" && g.slot !== "mid" && g.slot !== "outer");
  if (core.length === 0) return { score: 0, reasons: [] };
  const [lo, hi] = OCCASION_RULES[ctx.occasion].formality;
  const levels = core.map((g) => g.formality);
  const avg = mean(levels);
  const center = (lo + hi) / 2 + ctx.profile.formalityBias * 0.5;
  let score = 1 - Math.abs(avg - center) / 2;
  const spread = Math.max(...levels) - Math.min(...levels);
  if (spread >= 3) score -= 0.5;
  else if (spread === 2) score -= 0.2;
  const reasons: Part["reasons"] = [];
  if (score > 0.4) reasons.push(r("FORMALITY_MATCH", score, { occasion: ctx.occasion, level: Math.round(avg) }));
  if (spread >= 2) reasons.push(r("FORMALITY_MIXED", -0.3 * (spread - 1)));
  if (stretched) {
    score -= 0.3;
    reasons.push(r("FORMALITY_STRETCH", -0.3, { occasion: ctx.occasion }));
  }
  return { score: clamp(score), reasons };
}

// ───────────────────────────── Style ─────────────────────────────
function styleCoherence(pieces: Piece[], ctx: StylingContext): Part {
  const main = pieces.filter(isMain);
  const tagged = main.filter((g) => g.styles.length > 0);
  if (tagged.length === 0) return { score: 0, reasons: [] };

  const counts = new Map<string, number>();
  for (const g of tagged) for (const s of g.styles) counts.set(s, (counts.get(s) ?? 0) + 1);
  const [topStyle, topCount] = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]!;
  const coherence = (topCount / tagged.length) * 2 - 1; // 1 = tout le monde partage un style

  const weights = ctx.profile.styleWeights;
  const affinity = mean(tagged.map((g) => mean(g.styles.map((s) => weights[s] ?? 0))));
  const hasProfile = Object.keys(weights).length > 0;
  const score = hasProfile ? 0.5 * coherence + 0.5 * affinity : coherence;

  const reasons: Part["reasons"] = [];
  if (score > 0.3) {
    reasons.push(hasProfile && (weights[topStyle] ?? 0) > 0.15 ? r("STYLE_MATCH", score, { style: topStyle }) : r("STYLE_COHERENT", score, { style: topStyle }));
  }
  return { score: clamp(score), reasons };
}

// ───────────────────────────── Météo ─────────────────────────────
/** Chaleur totale portée : haut + couche + extérieur, plus la moitié du bas (une robe compte pour 1,5×). */
export function bodyWarmth(pieces: Piece[]): number {
  let total = 0;
  for (const g of pieces) {
    if (g.slot === "top" || g.slot === "mid" || g.slot === "outer") total += g.warmth;
    else if (g.slot === "bottom") total += g.warmth * 0.5;
    else if (g.slot === "onepiece") total += g.warmth * 1.5;
  }
  return total;
}

export function targetWarmth(feels: number): number {
  if (feels > 26) return 2.5;
  if (feels > 22) return 3.5;
  if (feels > 18) return 5;
  if (feels > 14) return 6.5;
  if (feels > 10) return 8;
  if (feels > 5) return 10;
  return 12;
}

function weatherFit(pieces: Piece[], ctx: StylingContext): Part {
  const w = ctx.weather;
  if (!w) return { score: 0, reasons: [] };
  const feels = w.feelsMin * 0.6 + w.feelsMax * 0.4;
  const diff = bodyWarmth(pieces) - targetWarmth(feels);
  let score = 1 - Math.abs(diff) / 4;
  const reasons: Part["reasons"] = [];
  const temp = Math.round(w.feelsMin);

  if (Math.abs(diff) <= 1.5) reasons.push(r("WEATHER_FIT", score, { feelsMin: temp, feelsMax: Math.round(w.feelsMax) }));
  else if (diff < 0) reasons.push(r("TOO_LIGHT", -Math.abs(diff) / 4, { feelsMin: temp }));
  else reasons.push(r("TOO_WARM", -Math.abs(diff) / 4, { feelsMax: Math.round(w.feelsMax) }));

  const outer = pieces.find((g) => g.slot === "outer");
  const needsOuter = w.feelsMin < COLD_BELOW || w.rainProb > RAIN_ABOVE;
  if (needsOuter) {
    if (outer) {
      score += 0.2;
      reasons.push(r("OUTER_FOR_WEATHER", 0.3, { garmentId: outer.id, rain: w.rainProb > RAIN_ABOVE ? 1 : 0, feelsMin: temp }));
    } else {
      score -= 0.5;
      reasons.push(r("NO_OUTER", -0.5, { feelsMin: temp, rain: w.rainProb > RAIN_ABOVE ? 1 : 0 }));
    }
  }

  const season = seasonOf(ctx.date);
  const off = pieces.filter((g) => isMain(g) && g.seasons.length > 0 && !g.seasons.includes(season));
  if (off.length > 0) {
    score -= Math.min(0.45, off.length * 0.15);
    reasons.push(r("SEASON_MISMATCH", -0.15 * off.length, { garmentId: off[0]!.id }));
  }
  return { score: clamp(score), reasons };
}

// ───────────────────────────── Silhouette ─────────────────────────────
const LOOSE = new Set(["relaxed", "oversized"]);
const FITTED = new Set(["slim", "tailored", "regular", "cropped"]);

function silhouette(pieces: Piece[]): Part {
  const top = pieces.find((g) => g.slot === "top");
  const bottom = pieces.find((g) => g.slot === "bottom");
  if (!top?.fit || !bottom?.fit) return { score: 0.1, reasons: [] };
  if (LOOSE.has(top.fit) && LOOSE.has(bottom.fit)) return { score: -0.3, reasons: [r("VOLUMES_HEAVY", -0.3)] };
  if ((LOOSE.has(top.fit) && FITTED.has(bottom.fit)) || (FITTED.has(top.fit) && LOOSE.has(bottom.fit))) {
    return { score: 0.5, reasons: [r("BALANCED_VOLUMES", 0.5, { top: top.fit, bottom: bottom.fit })] };
  }
  return { score: 0.15, reasons: [] };
}

// ───────────────────────────── Affinité personnelle ─────────────────────────────
function affinity(pieces: Piece[], ctx: StylingContext): Part {
  const p = ctx.profile;
  const main = pieces.filter(isMain);
  const reasons: Part["reasons"] = [];
  let score = 0;

  const doms = main.map((g) => g.colors[0]?.family).filter((f): f is string => !!f);
  const liked = doms.filter((f) => p.likedColors.includes(f));
  const avoided = doms.filter((f) => p.avoidedColors.includes(f));
  if (liked.length > 0) {
    const v = 0.3 + 0.2 * Math.min(2, liked.length - 1);
    score += v;
    reasons.push(r("LIKED_COLORS", v, { color: fam(liked[0]!) }));
  }
  if (avoided.length > 0) {
    score -= 0.6;
    reasons.push(r("AVOIDED_COLOR", -0.6, { color: fam(avoided[0]!) }));
  }

  const fav = main.find((g) => g.favorite);
  if (fav) {
    score += 0.15;
    reasons.push(r("FAVORITE_PIECE", 0.15, { garmentId: fav.id }));
  }

  const top = pieces.find((g) => g.slot === "top");
  const bottom = pieces.find((g) => g.slot === "bottom");
  if ((top && p.fitTop && top.fit === p.fitTop) || (bottom && p.fitBottom && bottom.fit === p.fitBottom)) {
    score += 0.2;
    reasons.push(r("PREFERRED_FIT", 0.2, { garmentId: (top && top.fit === p.fitTop ? top : bottom)!.id }));
  }

  const mid = pieces.find((g) => g.slot === "mid");
  if (mid && p.layering === "like") {
    score += 0.2;
    reasons.push(r("LAYERING_LIKED", 0.2, { garmentId: mid.id }));
  } else if (mid && p.layering === "avoid") {
    score -= 0.3;
    reasons.push(r("LAYERING_AVOIDED", -0.3, { garmentId: mid.id }));
  }

  // Associations apprises : couleurs (paires de familles) et pièces (haut + bas, bas + chaussures, haut + extérieur).
  const principal = pieces.filter((g) => g.slot === "top" || g.slot === "bottom" || g.slot === "onepiece" || g.slot === "mid" || g.slot === "outer" || g.slot === "shoes");
  const families = [...new Set(principal.map((g) => g.colors[0]?.family).filter((f): f is string => !!f))];
  let pairTotal = 0;
  let bestPair: { label: string; s: number } | null = null;
  for (let i = 0; i < families.length; i++) {
    for (let j = i + 1; j < families.length; j++) {
      const sc = p.colorPairScores[pairKey(families[i]!, families[j]!)] ?? 0;
      if (Math.abs(sc) < 0.1) continue;
      pairTotal += 0.4 * sc;
      if (!bestPair || Math.abs(sc) > Math.abs(bestPair.s)) bestPair = { label: `${fam(families[i]!)} + ${fam(families[j]!)}`.toLowerCase(), s: sc };
    }
  }
  if (bestPair) {
    const v = Math.max(-0.6, Math.min(0.6, pairTotal));
    score += v;
    reasons.push(bestPair.s > 0 ? r("LIKED_PAIR", v, { pair: bestPair.label }) : r("DISLIKED_PAIR", v, { pair: bestPair.label }));
  }
  const bySlot = (slot: Slot) => pieces.find((g) => g.slot === slot);
  const combos: [Piece | undefined, Piece | undefined][] = [[bySlot("top"), bySlot("bottom")], [bySlot("bottom"), bySlot("shoes")], [bySlot("top"), bySlot("outer")]];
  for (const [x, y] of combos) {
    if (!x || !y) continue;
    const sc = p.garmentPairScores[pairKey(x.id, y.id)] ?? 0;
    if (Math.abs(sc) < 0.1) continue;
    score += 0.5 * sc;
    reasons.push(sc > 0 ? r("LIKED_COMBO", 0.5 * sc, { garmentId: x.id, otherId: y.id }) : r("DISLIKED_COMBO", 0.5 * sc, { garmentId: x.id, otherId: y.id }));
    break; // une seule association citée
  }

  if (p.patterns === "none") {
    const patterned = main.find((g) => g.pattern && (BOLD.has(g.pattern) || MEDIUM.has(g.pattern)));
    if (patterned) {
      score -= 0.4;
      reasons.push(r("PATTERN_AVOIDED", -0.4, { garmentId: patterned.id }));
    }
  }
  return { score: clamp(score), reasons };
}

// ───────────────────────────── Colorimétrie ─────────────────────────────
const NEAR_FACE: Slot[] = ["top", "mid", "outer", "onepiece"];

function colorimetry(pieces: Piece[], ctx: StylingContext): Part {
  const pal = ctx.profile.palette;
  if (!pal || pal.colors.length === 0) return { score: 0, reasons: [] };
  const near = pieces.filter((g) => NEAR_FACE.includes(g.slot) || (g.slot === "accessory" && g.subcategory === "scarf"));
  if (near.length === 0) return { score: 0, reasons: [] };

  let best: { family: string; v: number } | null = null;
  let worst: { family: string; v: number } | null = null;
  const values = near.map((g) => {
    const c = g.colors[0];
    if (!c) return 0;
    const lab = { L: c.l, a: c.c * Math.cos((c.h * Math.PI) / 180), b: c.c * Math.sin((c.h * Math.PI) / 180) };
    const d = Math.min(...pal.colors.map((p) => deltaE(lab, p)));
    let v = d < 0.1 ? 1 : d < 0.16 ? 0.4 : d < 0.25 ? 0 : -0.4;
    if (c.isNeutral && v < 0) v = -0.15; // les neutres restent faciles à porter
    if (!best || v > best.v) best = { family: c.family, v };
    if (!worst || v < worst.v) worst = { family: c.family, v };
    return v;
  });
  const avg = mean(values) * pal.weight;
  const reasons: Part["reasons"] = [];
  if (avg > 0.3 && best) reasons.push(r("FLATTERING_NEAR_FACE", avg, { color: fam((best as { family: string }).family) }));
  else if (avg < -0.2 && worst) reasons.push(r("OFF_PALETTE_NEAR_FACE", avg, { color: fam((worst as { family: string }).family) }));
  return { score: clamp(avg), reasons };
}

// ───────────────────────────── Nouveauté ─────────────────────────────
function novelty(pieces: Piece[], ctx: StylingContext): Part {
  const reasons: Part["reasons"] = [];
  let score = 0;
  for (const g of pieces.filter(isMain)) {
    if (g.lastWornOn) {
      const days = daysBetween(g.lastWornOn, ctx.date);
      if (days >= 0 && days <= 3) {
        score -= 0.6;
        reasons.push(r("WORN_RECENTLY", -0.6, { garmentId: g.id, days }));
      } else if (days > 3 && days <= 7) {
        score -= 0.25;
        reasons.push(r("WORN_RECENTLY", -0.25, { garmentId: g.id, days }));
      } else if (days > RARELY_WORN_DAYS) {
        score += 0.4;
        reasons.push(r("RARELY_WORN", 0.4, { garmentId: g.id, days }));
      }
    } else if (daysBetween(g.createdOn, ctx.date) >= MIN_AGE_RARELY_WORN_DAYS) {
      score += 0.4;
      reasons.push(r("RARELY_WORN", 0.4, { garmentId: g.id, days: daysBetween(g.createdOn, ctx.date) }));
    }
  }
  return { score: clamp(score), reasons };
}

// ───────────────────────────── Assemblage ─────────────────────────────
export function signatureOf(items: OutfitItem[]): string {
  return items.filter((i) => i.slot !== "accessory").map((i) => i.garmentId).sort().join("+");
}

/** Petit bruit déterministe (date + tenue) : varie l'ordre des égalités d'un jour à l'autre. */
function jitter(date: string, signature: string): number {
  let h = 2166136261;
  for (const ch of `${date}|${signature}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return ((h >>> 0) % 1000) / 1000 - 0.5; // [-0.5, 0.5)
}

export type ScoreOptions = { partial?: boolean; stretched?: boolean };

export function scoreOutfit(ctx: StylingContext, items: OutfitItem[], opts: ScoreOptions = {}): ScoredOutfit {
  const byId = new Map(ctx.garments.map((g) => [g.id, g]));
  const pieces = items.map((i) => byId.get(i.garmentId)).filter((g): g is Piece => !!g);

  const parts: Record<ComponentName, Part> = {
    color_harmony: colorHarmony(pieces),
    formality: formality(pieces, ctx, opts.stretched ?? false),
    weather: opts.partial ? { score: 0, reasons: [] } : weatherFit(pieces, ctx),
    style: styleCoherence(pieces, ctx),
    affinity: affinity(pieces, ctx),
    pattern: patternBalance(pieces),
    silhouette: silhouette(pieces),
    novelty: opts.partial ? { score: 0, reasons: [] } : novelty(pieces, ctx),
    colorimetry: colorimetry(pieces, ctx),
  };

  const breakdown = {} as Breakdown;
  let total = 0;
  const reasons: Reason[] = [];
  // Poids de base, ajustés (±30 %) par l'usage de la personne puis renormalisés pour garder une somme de 1.
  const mult = ctx.profile.weightMultipliers ?? {};
  const names = Object.keys(WEIGHTS) as ComponentName[];
  const norm = names.reduce((sum, n) => sum + WEIGHTS[n] * (mult[n] ?? 1), 0);
  for (const name of names) {
    const weight = (WEIGHTS[name] * (mult[name] ?? 1)) / norm;
    const part = parts[name];
    total += weight * part.score;
    const rs = part.reasons.map((x) => ({ code: x.code, params: x.params, impact: weight * x.value }));
    breakdown[name] = { score: part.score, weight, reasons: rs };
    reasons.push(...rs);
  }
  reasons.sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact));

  const signature = signatureOf(items);
  const score = clamp((total + 1) / 2 + jitter(ctx.date, signature) * 0.01, 0, 1);

  const sorted = [...items].sort((a, b) => SLOT_ORDER.indexOf(a.slot) - SLOT_ORDER.indexOf(b.slot));
  return { items: sorted, score, breakdown, reasons, signature, stretched: opts.stretched ?? false, issues: [] };
}

export function slotsOf(items: OutfitItem[]): Set<Slot> {
  return new Set(items.map((i) => i.slot));
}

export { isMain };
