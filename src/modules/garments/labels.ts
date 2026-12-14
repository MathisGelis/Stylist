import { CATEGORIES, COLOR_FAMILIES, SUBCATEGORIES, type Category, type ColorFamily } from "./constants";

export function categoryLabel(category: string | null): string {
  return category && category in CATEGORIES ? CATEGORIES[category as Category] : "Pièce";
}

export function subcategoryLabel(category: string | null, subcategory: string | null): string | null {
  if (!category || !subcategory || !(category in SUBCATEGORIES)) return null;
  return SUBCATEGORIES[category as Category][subcategory] ?? null;
}

export function colorFamilyName(family: string | undefined | null): string | null {
  return family && family in COLOR_FAMILIES ? COLOR_FAMILIES[family as ColorFamily] : null;
}

/** « Pull · Marine » — repli « Pièce » tant que la catégorie n'est pas connue. */
export function garmentTitle(g: { category: string | null; subcategory: string | null; colors?: { family: string; rank: number }[] }): string {
  const base = subcategoryLabel(g.category, g.subcategory) ?? (g.category ? categoryLabel(g.category) : "Nouvelle pièce");
  const dominant = g.colors?.slice().sort((a, b) => a.rank - b.rank)[0];
  const color = colorFamilyName(dominant?.family);
  return color ? `${base} · ${color}` : base;
}
