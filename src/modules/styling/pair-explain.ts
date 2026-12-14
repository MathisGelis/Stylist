import { STYLES, type Style } from "@/modules/garments/constants";
import type { PairReason, PairReasonCode } from "./pair";

export type PairView = { viewer: "a" | "b"; nameA: string; nameB: string };

const NEGATIVE: ReadonlySet<PairReasonCode> = new Set<PairReasonCode>(["CLASH", "TOO_COLORFUL", "UNIFORM", "FORMALITY_GAP"]);
export const isPairNegative = (c: PairReasonCode) => NEGATIVE.has(c);

const style = (k: unknown) => (STYLES[k as Style] ?? String(k)).toLowerCase();

/** « de ta tenue » / « de la tenue de Camille », selon qui regarde. */
function side(v: PairView, s: unknown): string {
  const mine = (s === "a") === (v.viewer === "a");
  return mine ? "de ta tenue" : `de la tenue de ${s === "a" ? v.nameA : v.nameB}`;
}

const T: Record<PairReasonCode, (p: Record<string, string | number>, v: PairView) => string> = {
  SHARED_BASE: (p) => `Vous partagez une base de ${p.color}.`,
  ECHO: (p, v) => `Le ${p.c1} ${side(v, p.s1)} fait écho au ${p.c2} ${side(v, p.s2)}.`,
  PAIR_NEUTRAL: () => "Deux palettes sobres : l'ensemble reste harmonieux.",
  CLASH: (p, v) => `Le ${p.c1} ${side(v, p.s1)} et le ${p.c2} ${side(v, p.s2)} se concurrencent un peu.`,
  TOO_COLORFUL: () => "À vous deux, les couleurs se multiplient : l'ensemble est plus chargé.",
  UNIFORM: () => "Vous portez presque la même chose : un peu d'écart serait plus élégant.",
  FORMALITY_ALIGNED: () => "Vos niveaux d'habillé sont alignés.",
  FORMALITY_GAP: () => "L'écart d'habillé entre vos deux tenues est marqué.",
  SHARED_STYLE: (p) => `Vous partagez un même esprit : ${style(p.style)}.`,
  STYLE_NEIGHBOURS: (p) => `Vos styles se répondent (${style(p.s1)} et ${style(p.s2)}).`,
};

export function explainPairReason(r: PairReason, v: PairView): string {
  return T[r.code](r.params, v);
}

/** 2 à 4 raisons positives les plus fortes, puis au plus un point d'attention honnête. */
export function pickPairReasons(reasons: PairReason[]): PairReason[] {
  const seen = new Set<string>();
  const pos: PairReason[] = [];
  for (const r of reasons) {
    if (isPairNegative(r.code) || r.impact <= 0 || seen.has(r.code)) continue;
    seen.add(r.code);
    pos.push(r);
    if (pos.length === 3) break;
  }
  const attention = reasons.find((r) => isPairNegative(r.code));
  return attention ? [...pos, attention] : pos;
}

export function explainPair(reasons: PairReason[], v: PairView): string {
  return pickPairReasons(reasons).map((r) => explainPairReason(r, v)).join(" ");
}

/** Titre du duo : base commune, écho, ou simplement les deux prénoms. */
export function pairTitle(reasons: PairReason[], v: PairView): string {
  const base = reasons.find((r) => r.code === "SHARED_BASE");
  if (base) return `Une base de ${base.params.color}`;
  const echo = reasons.find((r) => r.code === "ECHO");
  if (echo) return `Écho de ${echo.params.c1}`;
  return `${v.nameA} & ${v.nameB}`;
}
