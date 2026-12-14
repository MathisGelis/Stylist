import type { Slot } from "@/modules/garments/constants";

/** Emplacement d'une pièce dans une tenue, selon sa catégorie et son type. */
export function slotFor(category: string | null, subcategory: string | null): Slot | null {
  switch (category) {
    case "top":
      return subcategory === "cardigan" ? "mid" : "top";
    case "bottom":
      return "bottom";
    case "dress":
      return "onepiece";
    case "outerwear":
      return subcategory === "blazer" ? "mid" : "outer";
    case "shoes":
      return "shoes";
    case "accessory":
      return "accessory";
    default:
      return null; // sport, détente, sous-vêtements : hors suggestions
  }
}

export function seasonOf(date: string): "winter" | "spring" | "summer" | "autumn" {
  const month = Number(date.slice(5, 7));
  if (month === 12 || month <= 2) return "winter";
  if (month <= 5) return "spring";
  if (month <= 8) return "summer";
  return "autumn";
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
