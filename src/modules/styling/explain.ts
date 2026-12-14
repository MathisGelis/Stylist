import { COLOR_FAMILIES, FITS, OCCASIONS, STYLES, type Fit, type Occasion, type Style } from "@/modules/garments/constants";
import { colorFamilyName } from "@/modules/garments/labels";
import type { EngineGarment, Noun, Reason, ReasonCode, ScoredOutfit, StylingContext } from "./types";
import { SLOT_ORDER } from "./constants";

const NEGATIVE: ReadonlySet<ReasonCode> = new Set<ReasonCode>([
  "COLOR_CLASH", "TOO_MANY_COLORS", "BLACK_NAVY", "PATTERN_OVERLOAD", "FORMALITY_MIXED", "FORMALITY_STRETCH",
  "TOO_LIGHT", "TOO_WARM", "NO_OUTER", "SEASON_MISMATCH", "VOLUMES_HEAVY", "AVOIDED_COLOR", "LAYERING_AVOIDED",
  "PATTERN_AVOIDED", "WORN_RECENTLY", "DISLIKED_PAIR", "DISLIKED_COMBO", "OFF_PALETTE_NEAR_FACE",
]);
export const isNegative = (code: ReasonCode) => NEGATIVE.has(code);

export const OCCASION_PHRASE: Record<Occasion, string> = {
  everyday: "une journée ordinaire", work: "le travail", work_formal: "un rendez-vous de travail important",
  date: "un rendez-vous", dinner: "un dîner", party: "une soirée", ceremony: "une cérémonie",
  active: "une journée active", travel: "un déplacement", home: "la maison",
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const be = (n: Noun) => (n.plural ? "sont" : "est");
const worn = (n: Noun) => `porté${n.fem ? "e" : ""}${n.plural ? "s" : ""}`;
/** « du pull », « de la chemise », « des baskets », « de l'écharpe » */
const de = (n: Noun) => n.text.replace(/^le /, "du ").replace(/^les /, "des ").replace(/^la /, "de la ").replace(/^l'/, "de l'");
const fitWord = (fit: string) => (FITS[fit as Fit] ?? fit).toLowerCase();

type Ctx = { noun: (id: unknown) => Noun; occasion: Occasion };

const TEMPLATES: Record<ReasonCode, (p: Record<string, string | number>, c: Ctx) => string> = {
  NEUTRAL_PALETTE: () => "Une palette entièrement neutre : facile à porter, rien ne jure.",
  NEUTRAL_BASE_WITH_ACCENT: (p) => `Une base neutre avec une seule touche de ${String(p.accent).toLowerCase()}.`,
  MONOCHROME: (p) => `Un camaïeu de ${String(p.color).toLowerCase()}, cohérent de haut en bas.`,
  ANALOGOUS_COLORS: (p) => `Le ${String(p.a).toLowerCase()} et le ${String(p.b).toLowerCase()} sont voisins : ils s'accordent naturellement.`,
  COMPLEMENTARY_COLORS: (p) => `Le ${String(p.a).toLowerCase()} et le ${String(p.b).toLowerCase()} se répondent sans se disputer.`,
  COLOR_CLASH: (p) => `Le ${String(p.a).toLowerCase()} et le ${String(p.b).toLowerCase()} se concurrencent un peu.`,
  TOO_MANY_COLORS: () => "Beaucoup de couleurs différentes : l'ensemble est plus chargé.",
  BLACK_NAVY: () => "Noir et marine ensemble : un contraste discret, à assumer.",
  SINGLE_PATTERN_FOCUS: (p, c) => `${cap(c.noun(p.garmentId).text)} ${be(c.noun(p.garmentId))} la seule pièce à motif : elle porte toute l'attention.`,
  PATTERN_OVERLOAD: () => "Plusieurs motifs se partagent la scène.",
  FORMALITY_MATCH: (_p, c) => `Le niveau d'habillé est bien calé pour ${OCCASION_PHRASE[c.occasion]}.`,
  FORMALITY_MIXED: () => "L'écart d'élégance entre les pièces est assez marqué.",
  FORMALITY_STRETCH: (_p, c) => `S'écarte un peu de ce qu'on attend pour ${OCCASION_PHRASE[c.occasion]} : tes pièces disponibles ne permettaient pas mieux.`,
  STYLE_MATCH: (p) => `L'ensemble tire vers le style ${(STYLES[p.style as Style] ?? String(p.style)).toLowerCase()}, qui fait partie de ceux que tu aimes.`,
  STYLE_COHERENT: (p) => `Les pièces partagent un même esprit (${(STYLES[p.style as Style] ?? String(p.style)).toLowerCase()}).`,
  WEATHER_FIT: (p) => (p.feelsMin === p.feelsMax ? `Bien calée pour ${p.feelsMin} °C ressentis.` : `Bien calée pour ${p.feelsMin} à ${p.feelsMax} °C ressentis.`),
  TOO_LIGHT: (p) => `Un peu légère pour ${p.feelsMin} °C : ajoute une couche si tu en as une.`,
  TOO_WARM: (p) => `Un peu chaude pour ${p.feelsMax} °C.`,
  OUTER_FOR_WEATHER: (p, c) => `${cap(c.noun(p.garmentId).text)} ${p.rain ? "te protège de la pluie" : `suffit pour ${p.feelsMin} °C`}.`,
  NO_OUTER: (p) => `Il manque une pièce d'extérieur pour ${p.feelsMin} °C${p.rain ? " et la pluie" : ""} : prévois-en une.`,
  SEASON_MISMATCH: (p, c) => `${cap(c.noun(p.garmentId).text)} ${be(c.noun(p.garmentId))} plutôt ${c.noun(p.garmentId).plural ? "des pièces" : "une pièce"} d'une autre saison.`,
  BALANCED_VOLUMES: (p) => `Coupe ${fitWord(String(p.top))} en haut, ${fitWord(String(p.bottom))} en bas : la silhouette reste équilibrée.`,
  VOLUMES_HEAVY: () => "Deux volumes amples ensemble : la silhouette est plus massive.",
  LIKED_COLORS: (p) => `Le ${String(p.color).toLowerCase()} fait partie de tes couleurs préférées.`,
  AVOIDED_COLOR: (p) => `Contient du ${String(p.color).toLowerCase()}, une couleur que tu évites d'habitude.`,
  FAVORITE_PIECE: (p, c) => `${cap(c.noun(p.garmentId).text)} ${c.noun(p.garmentId).plural ? "font" : "fait"} partie de tes favoris.`,
  PREFERRED_FIT: (p, c) => `La coupe ${de(c.noun(p.garmentId))} correspond à ce que tu préfères.`,
  LAYERING_LIKED: (p, c) => `${cap(c.noun(p.garmentId).text)} ajoute la superposition que tu aimes.`,
  LAYERING_AVOIDED: () => "Une superposition, que tu évites d'habitude.",
  PATTERN_AVOIDED: (p, c) => `${cap(c.noun(p.garmentId).text)} ${be(c.noun(p.garmentId))} à motif alors que tu préfères l'éviter.`,
  LIKED_PAIR: (p) => `L'association ${String(p.pair)} fait partie de celles que tu as aimées.`,
  DISLIKED_PAIR: (p) => `L'association ${String(p.pair)} ne t'a pas convaincu·e jusqu'ici.`,
  LIKED_COMBO: (p, c) => `Tu as déjà aimé ${c.noun(p.garmentId).text} avec ${c.noun(p.otherId).text}.`,
  DISLIKED_COMBO: (p, c) => `${cap(c.noun(p.garmentId).text)} avec ${c.noun(p.otherId).text} ne t'a pas convaincu·e jusqu'ici.`,
  FLATTERING_NEAR_FACE: (p) => `Le ${String(p.color).toLowerCase()} près du visage fait partie de ta palette (indicatif).`,
  OFF_PALETTE_NEAR_FACE: (p) => `Le ${String(p.color).toLowerCase()} près du visage s'éloigne un peu de ta palette (indicatif).`,
  RARELY_WORN: (p, c) => `${cap(c.noun(p.garmentId).text)} mérite${c.noun(p.garmentId).plural ? "nt" : ""} de sortir : pas ${worn(c.noun(p.garmentId))} depuis ${p.days} jours.`,
  WORN_RECENTLY: (p, c) => `${cap(c.noun(p.garmentId).text)} ${be(c.noun(p.garmentId))} ${worn(c.noun(p.garmentId))} il y a ${p.days} jour${Number(p.days) > 1 ? "s" : ""}.`,
};

export function explainReason(reason: Reason, garments: Map<string, EngineGarment>, occasion: Occasion): string {
  const noun = (id: unknown): Noun => garments.get(String(id))?.noun ?? { text: "la pièce", plural: false, fem: true };
  return TEMPLATES[reason.code](reason.params, { noun, occasion });
}

/** Raisons citées : 2 à 4 positives les plus fortes (une par code), puis au plus un point d'attention honnête. */
export function pickReasons(outfit: ScoredOutfit): Reason[] {
  const positives: Reason[] = [];
  const codes = new Set<string>();
  for (const r of outfit.reasons) {
    if (isNegative(r.code) || r.impact <= 0 || codes.has(r.code)) continue;
    codes.add(r.code);
    positives.push(r);
    if (positives.length === 4) break;
  }
  const attention = outfit.reasons.find((r) => isNegative(r.code) && r.impact <= -0.02);
  return attention ? [...positives, attention] : positives;
}

export function explainOutfit(outfit: ScoredOutfit, ctx: Pick<StylingContext, "garments" | "occasion">): string {
  const garments = new Map(ctx.garments.map((g) => [g.id, g]));
  const sentences = pickReasons(outfit).map((r) => explainReason(r, garments, ctx.occasion));
  return sentences.join(" ");
}

/** Titre éditorial : « Marine et camel », « Camaïeu bordeaux ». */
export function outfitTitle(outfit: ScoredOutfit, garments: EngineGarment[]): string {
  const byId = new Map(garments.map((g) => [g.id, g]));
  const families: string[] = [];
  for (const slot of ["top", "onepiece", "bottom", "outer", "shoes"] as const) {
    const item = outfit.items.find((i) => i.slot === slot);
    const f = item && byId.get(item.garmentId)?.colors[0]?.family;
    if (f && !families.includes(f)) families.push(f);
  }
  const name = (f: string) => (colorFamilyName(f) ?? (COLOR_FAMILIES as Record<string, string>)[f] ?? f).toLowerCase();
  if (families.length === 0) return "Tenue du jour";
  if (families.length === 1) return `Camaïeu ${name(families[0]!)}`;
  return cap(`${name(families[0]!)} et ${name(families[1]!)}`);
}

export { SLOT_ORDER, OCCASIONS };
