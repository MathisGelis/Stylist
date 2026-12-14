import { classifyFamily, isNeutralFamily } from "@/modules/colors/families";
import { hexToRgb, labToLch, rgbToOklab } from "@/modules/colors/oklab";
import { nounFor } from "./nouns";
import { EMPTY_PROFILE } from "./profile";
import { slotFor } from "./slots";
import type { EngineGarment, StylingContext } from "./types";

/** Aides de test et de démonstration : construit une pièce de moteur à partir de quelques champs. */
export function g(
  id: string,
  category: string,
  subcategory: string,
  hex: string,
  over: Partial<Omit<EngineGarment, "id" | "category" | "subcategory" | "colors" | "slot" | "noun">> = {},
): EngineGarment {
  const lch = labToLch(rgbToOklab(hexToRgb(hex)));
  const family = classifyFamily(lch);
  return {
    id, category, subcategory,
    slot: slotFor(category, subcategory)!,
    formality: 3, warmth: 3, pattern: "solid", fit: "regular", length: null,
    styles: ["minimalist"], seasons: [], lastWornOn: null, createdOn: "2026-01-01", favorite: false,
    noun: nounFor(category, subcategory),
    colors: [{ ...lch, family, isNeutral: isNeutralFamily(family), proportion: 1, rank: 0 }],
    ...over,
  };
}

export function ctx(garments: EngineGarment[], over: Partial<StylingContext> = {}): StylingContext {
  return { date: "2026-12-14", occasion: "work", weather: null, profile: EMPTY_PROFILE, garments, ...over };
}

/** Un dressing réaliste d'hiver : 4 hauts, 3 bas, 3 chaussures, 2 extérieurs, 1 couche, 2 accessoires. */
export function wardrobe(): EngineGarment[] {
  return [
    g("t-ecru", "top", "sweater", "#EDE6D6", { warmth: 4, fit: "relaxed", formality: 3, seasons: ["autumn", "winter"] }),
    g("t-white", "top", "shirt", "#FFFFFF", { warmth: 2, formality: 4 }),
    g("t-navy", "top", "sweater", "#1F2A44", { warmth: 4, formality: 3, seasons: ["autumn", "winter"] }),
    g("t-tee", "top", "tshirt", "#C06A4E", { warmth: 1, formality: 2, seasons: ["summer"], styles: ["casual"] }),
    g("b-grey", "bottom", "trousers", "#3A3A3A", { warmth: 3, formality: 4, fit: "regular" }),
    g("b-jeans", "bottom", "jeans", "#4B6A92", { warmth: 3, formality: 2, fit: "slim", styles: ["casual"] }),
    g("b-chino", "bottom", "chinos", "#C9AE8A", { warmth: 3, formality: 3 }),
    g("s-loafers", "shoes", "loafers", "#5A3A22", { warmth: 2, formality: 4 }),
    g("s-sneakers", "shoes", "sneakers", "#F4F1EA", { warmth: 2, formality: 2, styles: ["casual"] }),
    g("s-boots", "shoes", "ankle_boots", "#1C1C1C", { warmth: 3, formality: 3 }),
    g("o-coat", "outerwear", "coat", "#2B2B2B", { warmth: 5, formality: 4, seasons: ["winter"] }),
    g("o-trench", "outerwear", "trench", "#B98F5E", { warmth: 3, formality: 4, seasons: ["spring", "autumn"] }),
    g("m-cardi", "top", "cardigan", "#8A8A8A", { warmth: 3, formality: 3 }),
    g("a-scarf", "accessory", "scarf", "#6B1F2B", { warmth: 1, formality: 3 }),
    g("a-belt", "accessory", "belt", "#5A3A22", { warmth: 0, formality: 3 }),
  ];
}
