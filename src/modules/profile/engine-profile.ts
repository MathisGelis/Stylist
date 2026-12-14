import "server-only";
import type { Db } from "@/lib/db";
import { palettesForEngine } from "@/modules/colors/profile-service";
import { EMPTY_PROFILE, profileFromQuestionnaire, type EngineProfile } from "@/modules/styling";
import { scoreOf } from "./derive";
import { getStyleProfile } from "./service";
import { getLearning } from "./signals";
import { getUsageLearning } from "./usage-service";

const LIKE_AT = 0.25;

/** Profil du moteur pour une personne : questionnaire, apprentissage (signaux) et palette de colorimétrie. Strictement personnel. */
export async function buildEngineProfile(db: Db, userId: string): Promise<EngineProfile> {
  const [style, { derived }, palette, usage] = await Promise.all([getStyleProfile(db, userId), getLearning(db, userId), palettesForEngine(db, userId), getUsageLearning(db, userId)]);
  const base = Object.keys(style.answers).length > 0 ? profileFromQuestionnaire(style.answers) : EMPTY_PROFILE;

  const colorScores = derived.scores.color_family ?? {};
  const liked = new Set(base.likedColors.filter((c) => colorScores[c] === undefined));
  const avoided = new Set(base.avoidedColors.filter((c) => colorScores[c] === undefined));
  for (const [family, v] of Object.entries(colorScores)) {
    if (v >= LIKE_AT) liked.add(family);
    else if (v <= -LIKE_AT) avoided.add(family);
  }

  const styleScores = derived.scores.style ?? {};
  const styleWeights = Object.keys(styleScores).length > 0 ? styleScores : base.styleWeights;

  return {
    ...base,
    styleWeights,
    likedColors: [...liked],
    avoidedColors: [...avoided],
    colorPairScores: derived.scores.color_pair ?? {},
    garmentPairScores: derived.scores.garment_pair ?? {},
    formalityBias: Math.max(-1, Math.min(1, scoreOf(derived, "formality", "up") - scoreOf(derived, "formality", "down"))),
    palette,
    weightMultipliers: usage.enabled && usage.result.active ? usage.result.multipliers : {},
  };
}
