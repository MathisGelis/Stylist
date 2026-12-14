import { STYLES, type Style } from "@/modules/garments/constants";
import { colorFamilyName } from "@/modules/garments/labels";

export const HALF_LIFE_DAYS = 90;
export const RECENT_DAYS = 30;

export type SignalRow = { source: string; dimension: string; key: string; weight: number; createdAt: Date };
export type Learned = { dimension: string; key: string; direction: "up" | "down"; strength: number };
export type Derived = {
  /** Scores normalisés [-1, 1] par dimension puis par clé. */
  scores: Record<string, Record<string, number>>;
  /** Ce que l'application a appris récemment (30 derniers jours, hors questionnaire). */
  recent: Learned[];
};

const DAY_MS = 86_400_000;
export const signalKey = (dimension: string, key: string) => `${dimension}:${key}`;

/**
 * Agrège le journal de signaux : chaque poids décroît avec une demi-vie de 90 jours, puis la somme est
 * normalisée par tanh. `ignored` contient des clés « dimension:clé » écartées par l'utilisateur.
 */
export function deriveProfile(signals: SignalRow[], now: Date, ignored: ReadonlySet<string> = new Set()): Derived {
  const sums: Record<string, Record<string, number>> = {};
  const recentSums = new Map<string, { dimension: string; key: string; sum: number }>();

  for (const s of signals) {
    const id = signalKey(s.dimension, s.key);
    if (ignored.has(id)) continue;
    const ageDays = Math.max(0, (now.getTime() - s.createdAt.getTime()) / DAY_MS);
    const dim = (sums[s.dimension] ??= {});
    dim[s.key] = (dim[s.key] ?? 0) + s.weight * 0.5 ** (ageDays / HALF_LIFE_DAYS);

    if (ageDays <= RECENT_DAYS && s.source !== "questionnaire" && s.source !== "manual" && s.dimension !== "garment_pair") {
      const r = recentSums.get(id) ?? { dimension: s.dimension, key: s.key, sum: 0 };
      r.sum += s.weight;
      recentSums.set(id, r);
    }
  }

  const scores: Derived["scores"] = {};
  for (const [dimension, keys] of Object.entries(sums)) {
    scores[dimension] = Object.fromEntries(Object.entries(keys).map(([k, v]) => [k, Math.tanh(v / 3)]));
  }
  const recent = [...recentSums.values()]
    .filter((r) => Math.abs(r.sum) >= 1)
    .sort((a, b) => Math.abs(b.sum) - Math.abs(a.sum))
    .slice(0, 3)
    .map((r) => ({ dimension: r.dimension, key: r.key, direction: r.sum > 0 ? ("up" as const) : ("down" as const), strength: Math.abs(r.sum) }));
  return { scores, recent };
}

export function scoreOf(d: Derived, dimension: string, key: string): number {
  return d.scores[dimension]?.[key] ?? 0;
}

/** Clés d'une dimension triées par score décroissant, au-dessus d'un seuil. */
export function topKeys(d: Derived, dimension: string, min = 0.2, limit = 5): { key: string; score: number }[] {
  return Object.entries(d.scores[dimension] ?? {})
    .filter(([, v]) => v >= min)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key, score]) => ({ key, score }));
}

/** Phrase décrivant un apprentissage, à valider ou rejeter par l'utilisateur. */
export function describeLearned(l: Learned): string {
  const label = (dim: string, key: string): string => {
    if (dim === "style") return (STYLES[key as Style] ?? key).toLowerCase();
    if (dim === "color_family") return (colorFamilyName(key) ?? key).toLowerCase();
    if (dim === "color_pair") return key.split("+").map((f) => (colorFamilyName(f) ?? f).toLowerCase()).join(" + ");
    return key;
  };
  const what = label(l.dimension, l.key);
  const up = l.direction === "up";
  switch (l.dimension) {
    case "style": return up ? `Tu sembles aimer le style ${what}.` : `Tu sembles t'éloigner du style ${what}.`;
    case "color_family": return up ? `Le ${what} semble te plaire.` : `Le ${what} semble te plaire moins.`;
    case "color_pair": return up ? `L'association ${what} te plaît.` : `L'association ${what} te plaît moins.`;
    case "fit": return up ? `Tu aimes les coupes « ${what} ».` : `Tu évites les coupes « ${what} ».`;
    default: return up ? `Tendance positive : ${what}.` : `Tendance négative : ${what}.`;
  }
}
