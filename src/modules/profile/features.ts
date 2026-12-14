import { pairKey } from "@/modules/styling/pairs";

export type OutfitPiece = { id: string; slot: string; styles: string[]; family: string | null };
export type Features = { styles: string[]; colorPairs: string[]; garmentPairs: string[] };

const PRINCIPAL = new Set(["top", "mid", "bottom", "onepiece", "outer", "shoes"]);

/** Éléments d'une tenue dont on apprend : styles, associations de couleurs et de pièces. */
export function outfitFeatures(pieces: OutfitPiece[]): Features {
  const main = pieces.filter((p) => PRINCIPAL.has(p.slot));
  const styles = [...new Set(main.flatMap((p) => p.styles))];

  const families = [...new Set(main.map((p) => p.family).filter((f): f is string => !!f))];
  const colorPairs: string[] = [];
  for (let i = 0; i < families.length; i++) for (let j = i + 1; j < families.length; j++) colorPairs.push(pairKey(families[i]!, families[j]!));

  const slot = (s: string) => main.find((p) => p.slot === s);
  const garmentPairs: string[] = [];
  for (const [a, b] of [["top", "bottom"], ["bottom", "shoes"], ["top", "outer"]] as const) {
    const x = slot(a), y = slot(b);
    if (x && y) garmentPairs.push(pairKey(x.id, y.id));
  }
  return { styles, colorPairs, garmentPairs };
}
