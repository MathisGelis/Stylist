import type { Occasion, Slot } from "@/modules/garments/constants";
import type { ComponentName } from "./constants";

export type Noun = { text: string; plural: boolean; fem: boolean };

export type EngineColor = { l: number; c: number; h: number; family: string; isNeutral: boolean; proportion: number; rank: number };

export type EngineGarment = {
  id: string;
  category: string;
  subcategory: string | null;
  slot: Slot;
  formality: number;
  warmth: number;
  pattern: string | null;
  fit: string | null;
  length: string | null;
  styles: string[];
  seasons: string[];
  colors: EngineColor[];
  lastWornOn: string | null; // YYYY-MM-DD
  createdOn: string; // YYYY-MM-DD
  favorite: boolean;
  noun: Noun; // « le pull » (pour les explications)
};

export type Weather = { feelsMin: number; feelsMax: number; rainProb: number; wind: number };

export type EngineProfile = {
  styleWeights: Record<string, number>; // 0..1
  likedColors: string[];
  avoidedColors: string[];
  neverWear: string[]; // sous-catégories exclues
  patterns: "none" | "subtle" | "bold" | null;
  fitTop: string | null;
  fitBottom: string | null;
  layering: "like" | "neutral" | "avoid" | null;
  /** Associations apprises (clé « a+b » → score -1..1). */
  colorPairScores: Record<string, number>;
  garmentPairScores: Record<string, number>;
  /** -1 (préfère moins habillé) .. +1 (préfère plus habillé). */
  formalityBias: number;
  /** Palette recommandée (colorimétrie) en OKLab, avec le poids accordé selon la confiance. */
  palette: { colors: { L: number; a: number; b: number }[]; weight: number } | null;
  /** Ajustement borné (0,7 à 1,3) des poids du moteur, appris de l'usage réel de cette personne. */
  weightMultipliers: Partial<Record<ComponentName, number>>;
};

export type StylingContext = {
  date: string; // YYYY-MM-DD
  occasion: Occasion;
  weather: Weather | null;
  profile: EngineProfile;
  garments: EngineGarment[]; // déjà filtrées : portables, disponibles, non réservées
  /** Signatures à ne pas reproposer (déjà vues ou rejetées). */
  excludeSignatures?: string[];
  /** Pièces à écarter (par exemple portées hier si le réglage est actif). */
  excludeGarmentIds?: string[];
};

/** Raison calculée : codes et paramètres, jamais du texte libre. Rendue en français par `explain.ts`. */
export type ReasonCode =
  | "NEUTRAL_PALETTE" | "NEUTRAL_BASE_WITH_ACCENT" | "MONOCHROME" | "ANALOGOUS_COLORS" | "COMPLEMENTARY_COLORS"
  | "COLOR_CLASH" | "TOO_MANY_COLORS" | "BLACK_NAVY"
  | "SINGLE_PATTERN_FOCUS" | "PATTERN_OVERLOAD"
  | "FORMALITY_MATCH" | "FORMALITY_MIXED" | "FORMALITY_STRETCH"
  | "STYLE_MATCH" | "STYLE_COHERENT"
  | "WEATHER_FIT" | "TOO_LIGHT" | "TOO_WARM" | "OUTER_FOR_WEATHER" | "NO_OUTER" | "SEASON_MISMATCH"
  | "BALANCED_VOLUMES" | "VOLUMES_HEAVY"
  | "LIKED_PAIR" | "DISLIKED_PAIR" | "LIKED_COMBO" | "DISLIKED_COMBO" | "FLATTERING_NEAR_FACE" | "OFF_PALETTE_NEAR_FACE"
  | "LIKED_COLORS" | "AVOIDED_COLOR" | "FAVORITE_PIECE" | "PREFERRED_FIT" | "LAYERING_LIKED" | "LAYERING_AVOIDED" | "PATTERN_AVOIDED"
  | "RARELY_WORN" | "WORN_RECENTLY";

export type Reason = { code: ReasonCode; params: Record<string, string | number>; impact: number };

export type Breakdown = Record<ComponentName, { score: number; weight: number; reasons: Reason[] }>;

export type OutfitItem = { garmentId: string; slot: Slot };

export type ScoredOutfit = {
  items: OutfitItem[];
  score: number; // 0..1
  breakdown: Breakdown;
  reasons: Reason[]; // toutes les raisons, triées par impact absolu décroissant
  signature: string; // pièces principales (sans accessoires)
  stretched: boolean; // formalité élargie faute de mieux
  issues: string[]; // structure incomplète (composition manuelle)
};
