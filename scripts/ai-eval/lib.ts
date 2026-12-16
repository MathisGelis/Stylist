import { CATEGORIES, FITS, PATTERNS, SEASONS, SUBCATEGORIES, type Category } from "../../src/modules/garments/constants";

/** Vérité terrain d'une photo. Seuls `category` est obligatoire : un champ absent n'est simplement pas noté. */
export type Truth = {
  category: string;
  /** Autres catégories acceptées (ex. « Topwear » regroupe hauts et vestes). */
  categoryAlso?: string[] | null;
  subcategory?: string | null;
  pattern?: string | null;
  fit?: string | null;
  formality?: number | null;
  seasons?: string[] | null;
};

export type Predicted = { category: string; subcategory: string; pattern: string; formality: number; seasons: string[] };

/** Erreurs de saisie du fichier de référence (vide si tout est valide). */
export function validateTruth(truth: Record<string, Truth>, onDisk: ReadonlySet<string>): string[] {
  const problems: string[] = [];
  for (const [file, t] of Object.entries(truth)) {
    const err = (m: string) => problems.push(`${file} : ${m}`);
    if (!onDisk.has(file)) { err("photo introuvable dans le dossier"); continue; }
    if (!(t.category in CATEGORIES)) { err(`catégorie invalide ou vide (« ${t.category} »). Valeurs : ${Object.keys(CATEGORIES).join(", ")}`); continue; }
    if (t.categoryAlso != null && t.categoryAlso.some((c) => !(c in CATEGORIES))) err("categoryAlso contient une catégorie invalide");
    if (t.subcategory != null && !(t.subcategory in SUBCATEGORIES[t.category as Category])) err(`type invalide pour « ${t.category} » (« ${t.subcategory} »). Valeurs : ${Object.keys(SUBCATEGORIES[t.category as Category]).join(", ")}`);
    if (t.pattern != null && !(t.pattern in PATTERNS)) err(`motif invalide (« ${t.pattern} »). Valeurs : ${Object.keys(PATTERNS).join(", ")}`);
    if (t.fit != null && !(t.fit in FITS)) err(`coupe invalide (« ${t.fit} »). Valeurs : ${Object.keys(FITS).join(", ")}`);
    if (t.formality != null && (!Number.isInteger(t.formality) || t.formality < 1 || t.formality > 5)) err("formality doit être un entier de 1 à 5");
    if (t.seasons != null && (!Array.isArray(t.seasons) || t.seasons.length === 0 || t.seasons.some((x) => !(x in SEASONS)))) err(`seasons doit contenir au moins une valeur parmi : ${Object.keys(SEASONS).join(", ")}`);
  }
  return problems;
}

export type Outcome = { category: boolean; subcategory?: boolean; pattern?: boolean; formality?: boolean; seasonsF1?: number };

/** Compare une prédiction à la vérité ; ne note que les champs renseignés dans la vérité. */
export function scorePrediction(p: Predicted, t: Truth): Outcome {
  const o: Outcome = { category: p.category === t.category || (t.categoryAlso ?? []).includes(p.category) };
  if (t.subcategory != null) o.subcategory = p.subcategory === t.subcategory;
  if (t.pattern != null) o.pattern = p.pattern === t.pattern;
  if (t.formality != null) o.formality = Math.abs(p.formality - t.formality) <= 1;
  if (t.seasons != null) {
    const inter = p.seasons.filter((s) => t.seasons!.includes(s)).length;
    const pr = p.seasons.length ? inter / p.seasons.length : 0, rc = inter / t.seasons.length;
    o.seasonsF1 = pr + rc === 0 ? 0 : (2 * pr * rc) / (pr + rc);
  }
  return o;
}

type Acc = { sum: number; n: number };
export class Tally {
  private m: Record<string, Acc> = {};
  add(key: string, value: number | boolean | undefined) {
    if (value === undefined) return;
    const a = (this.m[key] ??= { sum: 0, n: 0 });
    a.sum += Number(value);
    a.n++;
  }
  /** Pourcentage « 83 % » ou « n/a » si aucune photo n'a ce champ. */
  pct(key: string): string {
    const a = this.m[key];
    return a && a.n > 0 ? `${((100 * a.sum) / a.n).toFixed(0)} % (${a.n})` : "non noté";
  }
}
