import type { Occasion, Slot } from "@/modules/garments/constants";

export const ENGINE_VERSION = "engine.v1";

/** Plage de formalité (1-5) attendue pour chaque occasion. */
export const OCCASION_RULES: Record<Occasion, { formality: [number, number]; hint: string }> = {
  everyday: { formality: [1, 3], hint: "Une journée ordinaire." },
  work: { formality: [2, 4], hint: "Le bureau, les rendez-vous de travail." },
  work_formal: { formality: [4, 5], hint: "Réunion importante, client, présentation." },
  date: { formality: [3, 5], hint: "Un rendez-vous." },
  dinner: { formality: [3, 5], hint: "Un dîner au restaurant ou chez des amis." },
  party: { formality: [3, 5], hint: "Une soirée." },
  ceremony: { formality: [4, 5], hint: "Mariage, cérémonie." },
  active: { formality: [1, 2], hint: "Marche, activité, journée dehors." },
  travel: { formality: [1, 3], hint: "Déplacement, voyage." },
  home: { formality: [1, 2], hint: "À la maison." },
};

/** Poids des composantes (somme = 1). La colorimétrie s'ajoutera au Lot 3. */
export const WEIGHTS = {
  color_harmony: 0.26,
  formality: 0.16,
  weather: 0.16,
  style: 0.15,
  affinity: 0.13,
  pattern: 0.06,
  silhouette: 0.05,
  novelty: 0.03,
} as const;
export type ComponentName = keyof typeof WEIGHTS;

/** Catégories jamais proposées dans les tenues quotidiennes. */
export const EXCLUDED_CATEGORIES = ["sport", "loungewear", "underwear"];

/** Seuils météo. */
export const COLD_BELOW = 14; // °C ressentis : un vêtement d'extérieur devient nécessaire
export const RAIN_ABOVE = 50; // % de probabilité de pluie

export const BEAM_WIDTH = 30;
export const PER_SLOT = 12;
export const MAIN_SLOTS: Slot[] = ["top", "mid", "bottom", "onepiece", "outer", "shoes"];
export const SLOT_ORDER: Slot[] = ["outer", "mid", "top", "onepiece", "bottom", "shoes", "accessory"];

/** Au-delà de ce nombre de jours sans port, une pièce est « peu portée ». */
export const RARELY_WORN_DAYS = 90;
export const MIN_AGE_RARELY_WORN_DAYS = 30;
