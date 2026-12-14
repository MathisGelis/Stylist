import { COLOR_FAMILIES, type ColorFamily } from "@/modules/garments/constants";
import type { Lch } from "./oklab";

const NEUTRAL_FAMILIES = new Set<ColorFamily>([
  "white", "cream", "beige", "grey", "black", "navy", "camel", "brown", "khaki",
]);

export function isNeutralFamily(f: ColorFamily): boolean {
  return NEUTRAL_FAMILIES.has(f);
}

export function colorFamilyLabel(f: ColorFamily): string {
  return COLOR_FAMILIES[f];
}

/** Classe une couleur OKLCH dans une famille de mode (heuristique, corrigeable par l'utilisateur). */
export function classifyFamily({ l, c, h }: Lch): ColorFamily {
  if (l < 0.27) return "black";
  const warmLight = h >= 40 && h < 105 && l > 0.88;
  if (c < 0.02 || (c < 0.035 && !warmLight)) {
    if (l > 0.93) return "white";
    if (l < 0.3) return "black";
    return "grey";
  }
  // Teintes chaudes peu saturées : écru, beige, camel, marron, kaki
  if (h >= 40 && h < 105 && c < 0.12) {
    if (l > 0.9) return "cream";
    if (l > 0.76) return "beige";
    if (l > 0.55) return h >= 90 && c < 0.085 ? "khaki" : "camel";
    if (l > 0.38) return h >= 90 ? "khaki" : "brown";
    return "brown";
  }
  if (h < 15 || h >= 355) return l < 0.42 ? "burgundy" : l > 0.8 ? "pink" : "red";
  if (h < 40) return l < 0.45 ? (c < 0.1 ? "brown" : "burgundy") : l > 0.8 ? "pink" : "red";
  if (h < 70) return l > 0.7 ? "orange" : "brown";
  if (h < 105) return "yellow";
  if (h < 165) return l < 0.5 ? "khaki" : "green";
  if (h < 250) return l < 0.35 ? "navy" : "blue";
  if (h < 295) return l < 0.35 ? "navy" : "blue";
  if (h < 335) return "purple";
  return l > 0.75 ? "pink" : "purple";
}
