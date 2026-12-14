import { classifyFamily, isNeutralFamily } from "@/modules/colors/families";
import { hexToRgb, labToLch, rgbToOklab } from "@/modules/colors/oklab";
import {
  CATEGORIES, COLOR_FAMILIES, COLOR_FAMILY_HEX, SUBCATEGORIES, type Category, type ColorFamily,
} from "@/modules/garments/constants";
import { nounFor, slotFor, type EngineGarment, type EngineProfile } from "@/modules/styling";

/** Pièce hypothétique : suffisamment décrite pour être évaluée par le moteur. */
export type PieceSpec = {
  category: string;
  subcategory: string;
  colorFamily: ColorFamily;
  colorHex?: string | null;
  formality: number;
  warmth: number;
};

export const specKey = (s: Pick<PieceSpec, "category" | "subcategory" | "colorFamily">) => `${s.category}:${s.subcategory}:${s.colorFamily}`;

/** Chaleur et saisons typiques d'un type de pièce, faute d'information plus précise. */
const WARMTH: Record<string, number> = {
  coat: 5, parka: 5, puffer: 5, trench: 3, jacket: 3, blazer: 3, raincoat: 3,
  sweater: 4, cardigan: 3, sweatshirt: 3, hoodie: 3, shirt: 2, blouse: 2, polo: 2, tshirt: 1, tank: 1, bodysuit: 1,
  trousers: 3, jeans: 3, chinos: 3, skirt: 2, shorts: 1, dress: 2, jumpsuit: 2,
  loafers: 2, sneakers: 2, derbies: 2, flats: 1, sandals: 1, boots: 4, ankle_boots: 3, heels: 1,
};
const SEASONS_OF: Record<string, string[]> = {
  coat: ["winter"], parka: ["winter"], puffer: ["winter"], trench: ["spring", "autumn"], raincoat: ["spring", "autumn", "winter"],
  sweater: ["autumn", "winter"], tshirt: ["spring", "summer"], tank: ["summer"], shorts: ["summer"], sandals: ["summer"], boots: ["autumn", "winter"], ankle_boots: ["autumn", "winter", "spring"],
};

export function defaultWarmth(subcategory: string): number {
  return WARMTH[subcategory] ?? 3;
}

export function hypothetical(spec: PieceSpec, profile: Pick<EngineProfile, "styleWeights">, today: string, id = `hyp:${specKey(spec)}`): EngineGarment {
  const hex = spec.colorHex ?? COLOR_FAMILY_HEX[spec.colorFamily];
  const lch = labToLch(rgbToOklab(hexToRgb(hex)));
  const family = spec.colorHex ? classifyFamily(lch) : spec.colorFamily;
  const styles = Object.entries(profile.styleWeights).filter(([, v]) => v > 0.3).sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k]) => k);
  return {
    id,
    category: spec.category,
    subcategory: spec.subcategory,
    slot: slotFor(spec.category, spec.subcategory) ?? "top",
    formality: spec.formality,
    warmth: spec.warmth,
    pattern: "solid",
    fit: "regular",
    length: null,
    styles,
    seasons: SEASONS_OF[spec.subcategory] ?? [],
    colors: [{ ...lch, family, isNeutral: isNeutralFamily(family), proportion: 1, rank: 0 }],
    lastWornOn: null,
    createdOn: today, // pas de bonus « jamais portée »
    favorite: false,
    noun: nounFor(spec.category, spec.subcategory),
  };
}

/** « Mocassins · Marron » — même format que les titres du dressing. */
export function specTitle(spec: Pick<PieceSpec, "category" | "subcategory" | "colorFamily">): string {
  const sub = SUBCATEGORIES[spec.category as Category]?.[spec.subcategory] ?? CATEGORIES[spec.category as Category] ?? "Pièce";
  return `${sub} · ${COLOR_FAMILIES[spec.colorFamily]}`;
}
