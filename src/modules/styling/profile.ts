import type { EngineProfile } from "./types";

export const EMPTY_PROFILE: EngineProfile = {
  styleWeights: {}, likedColors: [], avoidedColors: [], neverWear: [], patterns: null, fitTop: null, fitBottom: null, layering: null,
  colorPairScores: {}, garmentPairScores: {}, formalityBias: 0, palette: null, weightMultipliers: {},
};

const arr = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
const str = (v: unknown): string | null => (typeof v === "string" && v !== "" ? v : null);

/**
 * Profil de moteur construit à partir des réponses au questionnaire (Lot 2).
 * Le profil évolutif (signaux likes/ports) viendra l'enrichir au Lot 3.
 */
export function profileFromQuestionnaire(answers: Record<string, unknown>): EngineProfile {
  const fit = (v: unknown) => {
    const s = str(v);
    return s && s !== "any" ? s : null;
  };
  const patterns = str(answers.patterns);
  const layering = str(answers.layering);
  return {
    styleWeights: Object.fromEntries(arr(answers.styleWords).map((s) => [s, 1])),
    likedColors: arr(answers.likedColors),
    avoidedColors: arr(answers.avoidedColors),
    neverWear: arr(answers.neverWear),
    patterns: patterns === "none" || patterns === "subtle" || patterns === "bold" ? patterns : null,
    fitTop: fit(answers.fitTop),
    fitBottom: fit(answers.fitBottom),
    layering: layering === "like" || layering === "neutral" || layering === "avoid" ? layering : null,
    colorPairScores: {}, garmentPairScores: {}, formalityBias: 0, palette: null, weightMultipliers: {},
  };
}
