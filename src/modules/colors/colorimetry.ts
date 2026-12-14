import { SEASONS, type SeasonKey } from "./seasons";

/** Estimation sur trois axes : température (-1 froid … +1 chaud), profondeur (0 clair … 1 foncé), clarté (0 doux … 1 vif). */
export type Estimate = { temp: number; depth: number; clarity: number; contrast: number };

const clamp = (x: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, x));

// ───────────────────────────── Questionnaire ─────────────────────────────
export type Option = [value: string, label: string];
export type ColorQuestion = { id: keyof ColorAnswers; title: string; hint?: string; options: Option[] };
export type ColorAnswers = Partial<Record<"skin" | "hair" | "eyes" | "sun" | "jewelry" | "veins" | "white", string>>;

export const COLOR_QUESTIONS: ColorQuestion[] = [
  { id: "skin", title: "Ton teint", hint: "Sans bronzage, à la lumière du jour.", options: [["very_light", "Très clair"], ["light", "Clair"], ["medium", "Moyen"], ["tan", "Mat"], ["deep", "Foncé"]] },
  { id: "hair", title: "Ta couleur de cheveux naturelle", options: [["blond", "Blond"], ["light_brown", "Châtain clair"], ["red", "Roux"], ["brown", "Châtain"], ["dark_brown", "Brun foncé"], ["black", "Noir"]] },
  { id: "eyes", title: "La couleur de tes yeux", options: [["blue", "Bleus"], ["green", "Verts"], ["hazel", "Noisette"], ["brown", "Marron"], ["dark_brown", "Marron très foncé"]] },
  { id: "sun", title: "Au soleil, ta peau…", options: [["burns", "Rougit facilement"], ["mixed", "Rougit puis bronze"], ["tans", "Bronze facilement"]] },
  { id: "jewelry", title: "Les bijoux qui te vont le mieux", options: [["gold", "Dorés"], ["silver", "Argentés"], ["both", "Les deux"]] },
  { id: "veins", title: "La couleur de tes veines (poignet)", options: [["green", "Plutôt vertes"], ["blue", "Plutôt bleues ou violettes"], ["both", "Les deux, ou je ne sais pas"]] },
  { id: "white", title: "Quel blanc te va le mieux ?", hint: "Blanc pur ou blanc cassé (ivoire) près du visage.", options: [["ivory", "Blanc cassé, ivoire"], ["pure", "Blanc pur"], ["both", "Les deux"]] },
];

const SKIN_DEPTH: Record<string, number> = { very_light: 0.1, light: 0.25, medium: 0.5, tan: 0.7, deep: 0.9 };
const HAIR_DEPTH: Record<string, number> = { blond: 0.15, light_brown: 0.35, red: 0.4, brown: 0.55, dark_brown: 0.8, black: 0.95 };
const EYE_DEPTH: Record<string, number> = { blue: 0.25, green: 0.4, hazel: 0.5, brown: 0.7, dark_brown: 0.9 };
const EYE_CLEAR: Record<string, number> = { blue: 0.8, green: 0.8, hazel: 0.5, brown: 0.3, dark_brown: 0.2 };

function contrastOf(hairDepth: number, skinDepth: number, eyeDepth: number): number {
  return clamp(Math.max(Math.abs(hairDepth - skinDepth), Math.abs(eyeDepth - skinDepth) * 0.7) / 0.6);
}

/** Estimation à partir du questionnaire. `completeness` = part des questions répondues. */
export function estimateFromAnswers(a: ColorAnswers): (Estimate & { completeness: number }) | null {
  const answered = Object.values(a).filter(Boolean).length;
  if (answered < 3) return null;

  const temps: [number, number][] = [];
  if (a.jewelry) temps.push([a.jewelry === "gold" ? 1 : a.jewelry === "silver" ? -1 : 0, 0.3]);
  if (a.veins) temps.push([a.veins === "green" ? 1 : a.veins === "blue" ? -1 : 0, 0.25]);
  if (a.white) temps.push([a.white === "ivory" ? 1 : a.white === "pure" ? -1 : 0, 0.25]);
  if (a.sun) temps.push([a.sun === "tans" ? 0.4 : a.sun === "burns" ? -0.4 : 0, 0.1]);
  const warmHints = (a.hair === "red" ? 0.6 : 0) + (a.eyes === "green" || a.eyes === "hazel" ? 0.2 : 0);
  if (a.hair || a.eyes) temps.push([clamp(warmHints, -1, 1), 0.1]);
  const wsum = temps.reduce((s, [, w]) => s + w, 0);
  const temp = wsum > 0 ? clamp(temps.reduce((s, [v, w]) => s + v * w, 0) / wsum, -1, 1) : 0;

  const depths: [number, number][] = [];
  if (a.hair) depths.push([HAIR_DEPTH[a.hair] ?? 0.5, 0.4]);
  if (a.eyes) depths.push([EYE_DEPTH[a.eyes] ?? 0.5, 0.3]);
  if (a.skin) depths.push([SKIN_DEPTH[a.skin] ?? 0.5, 0.3]);
  const dsum = depths.reduce((s, [, w]) => s + w, 0);
  const depth = dsum > 0 ? depths.reduce((s, [v, w]) => s + v * w, 0) / dsum : 0.5;

  const skin = a.skin ? SKIN_DEPTH[a.skin]! : depth;
  const hair = a.hair ? HAIR_DEPTH[a.hair]! : depth;
  const eye = a.eyes ? EYE_DEPTH[a.eyes]! : depth;
  const contrast = contrastOf(hair, skin, eye);
  const clarity = clamp(0.5 * (a.eyes ? EYE_CLEAR[a.eyes]! : 0.5) + 0.5 * contrast);
  return { temp, depth, clarity, contrast, completeness: answered / COLOR_QUESTIONS.length };
}

// ───────────────────────────── Mesures sur photo ─────────────────────────────
export type Lch = { l: number; c: number; h: number };
export type Measurements = { skin: Lch; hair: Lch; eye: Lch };

export function estimateFromMeasurements(m: Measurements): Estimate {
  const temp = clamp((m.skin.h - 52) / 18, -1, 1);
  const skinDepth = clamp((0.88 - m.skin.l) / 0.45);
  const hairDepth = clamp((0.75 - m.hair.l) / 0.65);
  const eyeDepth = clamp((0.7 - m.eye.l) / 0.55);
  const depth = 0.4 * hairDepth + 0.3 * eyeDepth + 0.3 * skinDepth;
  const contrast = contrastOf(hairDepth, skinDepth, eyeDepth);
  const clarity = clamp(0.5 * clamp(m.eye.c / 0.1) + 0.5 * contrast);
  return { temp, depth, clarity, contrast };
}

// ───────────────────────────── Saison, étiquettes, fusion ─────────────────────────────
export type SeasonMatch = { season: SeasonKey; distance: number };

export function rankSeasons(e: Pick<Estimate, "temp" | "depth" | "clarity">): SeasonMatch[] {
  return SEASONS.map((s) => ({
    season: s.key,
    distance: Math.hypot(1.2 * ((e.temp - s.proto.temp) / 2), e.depth - s.proto.depth, 0.8 * (e.clarity - s.proto.clarity)),
  })).sort((a, b) => a.distance - b.distance);
}

export type Traits = { undertone: "warm" | "cool" | "neutral"; value: "light" | "medium" | "deep"; chroma: "soft" | "bright"; contrast: "low" | "medium" | "high" };

export function traitsOf(e: Estimate): Traits {
  return {
    undertone: e.temp > 0.25 ? "warm" : e.temp < -0.25 ? "cool" : "neutral",
    value: e.depth < 0.33 ? "light" : e.depth > 0.62 ? "deep" : "medium",
    chroma: e.clarity >= 0.5 ? "bright" : "soft",
    contrast: e.contrast < 0.33 ? "low" : e.contrast < 0.66 ? "medium" : "high",
  };
}

export type Confidence = "low" | "medium" | "high";

export const LIMITS = [
  "La lumière, l'appareil photo, le maquillage, une coloration, un bronzage ou un écran peuvent fausser les mesures.",
  "C'est un point de départ pour explorer, pas un verdict : si une couleur te va mieux que sa catégorie, fie-toi à ton œil.",
];

export type Fusion = Estimate & { season: SeasonKey; alternatives: SeasonKey[]; confidence: Confidence; sources: ("questionnaire" | "photo")[]; notes: string[] };

/**
 * Fusion questionnaire (0,6) / photo (0,4). Une confiance « élevée » exige les deux sources concordantes, un questionnaire
 * presque complet et une photo sans défaut ; le questionnaire seul plafonne à « moyenne ».
 */
export function fuse(q: (Estimate & { completeness: number }) | null, photo: { estimate: Estimate; flags: string[] } | null): Fusion | null {
  if (!q && !photo) return null;
  const notes: string[] = [];
  const sources: Fusion["sources"] = [];
  let est: Estimate;
  let confidence: Confidence;

  const photoUsable = photo !== null;
  const photoClean = photoUsable && photo.flags.length === 0;

  if (q && photoUsable) {
    const wq = 0.6, wp = photoClean ? 0.4 : 0.2;
    const norm = wq + wp;
    const mix = (a: number, b: number) => (a * wq + b * wp) / norm;
    est = { temp: mix(q.temp, photo.estimate.temp), depth: mix(q.depth, photo.estimate.depth), clarity: mix(q.clarity, photo.estimate.clarity), contrast: mix(q.contrast, photo.estimate.contrast) };
    sources.push("questionnaire", "photo");
    const agree = Math.abs(q.temp - photo.estimate.temp) <= 0.6 && Math.abs(q.depth - photo.estimate.depth) <= 0.25;
    if (!agree) notes.push("Le questionnaire et la photo ne vont pas dans le même sens.");
    if (!photoClean) notes.push("La photo présente des défauts de mesure : elle compte moins.");
    confidence = agree && photoClean && q.completeness >= 0.85 ? "high" : agree && q.completeness >= 0.5 ? "medium" : "low";
  } else if (q) {
    est = q;
    sources.push("questionnaire");
    confidence = q.completeness >= 0.85 ? "medium" : "low";
    notes.push("Sans photo mesurée, l'estimation repose uniquement sur tes réponses.");
  } else {
    est = photo!.estimate;
    sources.push("photo");
    confidence = "low";
    notes.push("Sans questionnaire, l'estimation repose uniquement sur la photo.");
  }
  const ranked = rankSeasons(est);
  // Deux familles quasi à égalité : la confiance ne peut pas être élevée.
  if (ranked[1] && ranked[1].distance - ranked[0]!.distance < 0.04 && confidence === "high") confidence = "medium";
  return { ...est, season: ranked[0]!.season, alternatives: ranked.slice(1, 3).map((r) => r.season), confidence, sources, notes };
}

/** Choix manuel par axes : renvoie l'estimation correspondante. */
export function estimateFromTraits(t: Pick<Traits, "undertone" | "value" | "chroma">): Estimate {
  return {
    temp: t.undertone === "warm" ? 0.7 : t.undertone === "cool" ? -0.7 : 0,
    depth: t.value === "light" ? 0.2 : t.value === "deep" ? 0.85 : 0.5,
    clarity: t.chroma === "bright" ? 0.85 : 0.2,
    contrast: 0.5,
  };
}

