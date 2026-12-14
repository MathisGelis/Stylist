import { SUBCATEGORIES, type Category } from "@/modules/garments/constants";
import type { Noun } from "./types";

const FEMININE = new Set(["blouse", "shirt", "skirt", "dress", "jumpsuit", "jacket", "parka", "puffer", "belt", "scarf", "tie", "watch", "bag_f"]);
const PLURAL = new Set(["sneakers", "loafers", "boots", "ankle_boots", "heels", "flats", "sandals", "derbies", "sunglasses"]);
const PLURAL_FEM = new Set(["sneakers", "boots", "ankle_boots", "flats", "sandals", "sunglasses"]);
const ELIDED = new Set(["raincoat", "scarf"]); // l'imperméable, l'écharpe

/** « le pull », « la chemise », « les baskets » : accords utilisés par les explications. */
export function nounFor(category: string | null, subcategory: string | null): Noun {
  const label = category && subcategory ? SUBCATEGORIES[category as Category]?.[subcategory] : undefined;
  if (!label || !subcategory) return { text: "la pièce", plural: false, fem: true };
  const name = label.toLowerCase().replace(/, .*/, "");
  if (PLURAL.has(subcategory)) return { text: `les ${name}`, plural: true, fem: PLURAL_FEM.has(subcategory) };
  if (ELIDED.has(subcategory)) return { text: `l'${name}`, plural: false, fem: FEMININE.has(subcategory) };
  const fem = FEMININE.has(subcategory);
  return { text: `${fem ? "la" : "le"} ${name}`, plural: false, fem };
}
