import { COLOR_FAMILY_HEX, FITS, STYLES, type ColorFamily, type Fit, type Style } from "@/modules/garments/constants";
import { colorFamilyName } from "@/modules/garments/labels";
import { topKeys, type Derived } from "./derive";

export type Portrait = {
  /** 3 à 5 phrases, générées par gabarits à partir des scores appris (jamais de texte libre non fondé). */
  text: string;
  styles: { key: string; label: string }[];
  colors: { family: ColorFamily; label: string }[];
  pairs: { a: ColorFamily; b: ColorFamily; label: string }[];
  fits: string[];
};

const lower = (s: string) => s.toLowerCase();
const list = (xs: string[]) => (xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} et ${xs.at(-1)}`);
const GOALS: Record<string, string> = {
  color: "oser davantage la couleur", elegance: "gagner en élégance", simplify: "simplifier tes matins",
  layering: "mieux superposer", wardrobe: "mieux utiliser ton dressing",
};

/** Portrait éditorial d'une personne : styles dominants, couleurs et associations préférées. */
export function portraitOf(d: Derived, answers: Record<string, unknown> = {}): Portrait | null {
  const styles = topKeys(d, "style", 0.25, 3).map(({ key }) => ({ key, label: STYLES[key as Style] ?? key }));
  const colors = topKeys(d, "color_family", 0.25, 4).filter(({ key }) => key in COLOR_FAMILY_HEX).map(({ key }) => ({ family: key as ColorFamily, label: colorFamilyName(key) ?? key }));
  const pairs = topKeys(d, "color_pair", 0.3, 3).map(({ key }) => {
    const [a, b] = key.split("+") as [ColorFamily, ColorFamily];
    return { a, b, label: `${lower(colorFamilyName(a) ?? a)} + ${lower(colorFamilyName(b) ?? b)}` };
  });
  const fits = topKeys(d, "fit", 0.3, 2).map(({ key }) => lower(FITS[key as Fit] ?? key));
  if (styles.length === 0 && colors.length === 0) return null;

  const sentences: string[] = [];
  if (styles.length === 1) sentences.push(`Ton style tire vers le ${lower(styles[0]!.label)}.`);
  else if (styles.length >= 2) sentences.push(`Ton style tire vers le ${lower(styles[0]!.label)}, avec ${styles.length > 2 ? "des touches" : "une touche"} de ${list(styles.slice(1).map((s) => lower(s.label)))}.`);
  if (colors.length > 0) sentences.push(`Tu portes volontiers du ${list(colors.map((c) => lower(c.label)))}.`);
  if (pairs.length > 0) sentences.push(`${pairs.length > 1 ? "Les associations" : "L'association"} ${list(pairs.map((p) => p.label))} ${pairs.length > 1 ? "reviennent" : "revient"} souvent dans ce que tu aimes.`);
  if (fits.length > 0) sentences.push(`Côté coupes, tu préfères ${list(fits)}.`);
  const goals = Array.isArray(answers.goals) ? (answers.goals as string[]).map((g) => GOALS[g]).filter((x): x is string => !!x) : [];
  if (goals.length > 0) sentences.push(`Tu veux ${list(goals)}.`);
  return { text: sentences.join(" "), styles, colors, pairs, fits };
}
