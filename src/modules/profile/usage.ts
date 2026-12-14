import { WEIGHTS, type ComponentName } from "@/modules/styling/constants";

export type UsageSample = { components: Partial<Record<ComponentName, number>>; outcome: 1 | -1 };

export const MIN_SAMPLES = 12;
export const MIN_PER_CLASS = 3;
export const MAX_ADJUST = 0.3; // ±30 %

export type UsageResult = {
  n: number;
  positives: number;
  negatives: number;
  /** Corrélation de Pearson (-1..1) entre la note de chaque composante et l'issue (aimée ou portée / écartée). */
  correlations: Partial<Record<ComponentName, number>>;
  multipliers: Partial<Record<ComponentName, number>>;
  /** Assez de données (des tenues aimées ET des tenues écartées) pour ajuster quoi que ce soit. */
  active: boolean;
};

const NAMES = Object.keys(WEIGHTS) as ComponentName[];
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/**
 * Apprend quels critères comptent pour cette personne : ceux dont la note est corrélée à ce qu'elle aime ou porte
 * voient leur poids monter (jusqu'à +30 %), ceux qui sont corrélés à ce qu'elle écarte, baisser (jusqu'à −30 %).
 * La confiance croît avec le nombre de tenues (pleine à 40). Sans données suffisantes : aucun ajustement.
 */
export function learnWeights(samples: UsageSample[]): UsageResult {
  const positives = samples.filter((s) => s.outcome === 1).length;
  const negatives = samples.length - positives;
  const empty: UsageResult = { n: samples.length, positives, negatives, correlations: {}, multipliers: {}, active: false };
  if (samples.length < MIN_SAMPLES || positives < MIN_PER_CLASS || negatives < MIN_PER_CLASS) return empty;

  const y = samples.map((s) => s.outcome);
  const my = mean(y);
  const sy = Math.sqrt(mean(y.map((v) => (v - my) ** 2)));
  const confidence = Math.min(1, samples.length / 40);
  const correlations: UsageResult["correlations"] = {};
  const multipliers: UsageResult["multipliers"] = {};
  for (const name of NAMES) {
    const x = samples.map((s) => s.components[name] ?? 0);
    const mx = mean(x);
    const sx = Math.sqrt(mean(x.map((v) => (v - mx) ** 2)));
    const r = sx < 1e-9 || sy < 1e-9 ? 0 : mean(x.map((v, i) => (v - mx) * (y[i]! - my))) / (sx * sy);
    correlations[name] = r;
    multipliers[name] = Math.max(1 - MAX_ADJUST, Math.min(1 + MAX_ADJUST, 1 + MAX_ADJUST * r * confidence));
  }
  return { n: samples.length, positives, negatives, correlations, multipliers, active: true };
}

const SENTENCES: Record<ComponentName, [pos: string, neg: string]> = {
  color_harmony: ["Les harmonies de couleurs pèsent beaucoup dans tes choix.", "Tu aimes parfois des associations de couleurs plus audacieuses que la règle."],
  formality: ["Le bon niveau d'habillé est déterminant pour toi.", "Tu t'écartes volontiers du niveau d'habillé attendu."],
  weather: ["Tu tiens à des tenues bien adaptées à la météo.", "La météo compte moins que le reste dans tes choix."],
  style: ["La cohérence de style compte beaucoup pour toi.", "Tu aimes mélanger les styles."],
  affinity: ["Tes goûts personnels (couleurs, associations) guident tes choix.", "Tu sors volontiers de tes habitudes de couleurs et d'associations."],
  pattern: ["Les motifs bien dosés te plaisent.", "Tu évites les motifs marqués."],
  silhouette: ["Les volumes équilibrés te plaisent.", "Tu aimes les silhouettes plus tranchées."],
  novelty: ["Tu aimes porter des pièces que tu portes peu.", "Tu préfères les valeurs sûres : tes pièces favorites reviennent."],
  colorimetry: ["Les couleurs de ta palette te plaisent près du visage.", "Tu t'éloignes volontiers de ta palette près du visage."],
};

/** « Ce qui marche pour toi » : jusqu'à deux critères qui comptent, et un critère qui compte moins. */
export function describeUsage(r: UsageResult): string[] {
  if (!r.active) return [];
  const ranked = NAMES.map((n) => ({ n, c: r.correlations[n] ?? 0 })).sort((a, b) => b.c - a.c);
  const out = ranked.filter((x) => x.c >= 0.15).slice(0, 2).map((x) => SENTENCES[x.n][0]);
  const worst = ranked.at(-1)!;
  if (worst.c <= -0.15) out.push(SENTENCES[worst.n][1]);
  return out;
}
