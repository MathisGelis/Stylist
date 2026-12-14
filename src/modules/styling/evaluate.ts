import type { Slot } from "@/modules/garments/constants";
import { eligibleGarments } from "./generate";
import { scoreOutfit } from "./score";
import type { OutfitItem, Reason, ScoredOutfit, StylingContext } from "./types";
import { OCCASION_RULES } from "./constants";

export type Issue = "MISSING_TOP" | "MISSING_BOTTOM" | "MISSING_SHOES" | "DUPLICATE_SLOT" | "ONEPIECE_WITH_TOP_BOTTOM" | "UNKNOWN_GARMENT";

/** Évalue une tenue composée à la main (mêmes notes et raisons que le moteur). Ne bloque jamais, signale les manques. */
export function evaluateOutfit(ctx: StylingContext, garmentIds: string[]): ScoredOutfit {
  const byId = new Map(ctx.garments.map((g) => [g.id, g]));
  const issues: Issue[] = [];
  const items: OutfitItem[] = [];
  for (const id of garmentIds) {
    const g = byId.get(id);
    if (!g) { issues.push("UNKNOWN_GARMENT"); continue; }
    items.push({ garmentId: g.id, slot: g.slot });
  }

  const count = (slot: Slot) => items.filter((i) => i.slot === slot).length;
  const single: Slot[] = ["top", "mid", "bottom", "onepiece", "outer", "shoes"];
  if (single.some((s) => count(s) > 1)) issues.push("DUPLICATE_SLOT");
  if (count("onepiece") > 0 && (count("top") > 0 || count("bottom") > 0)) issues.push("ONEPIECE_WITH_TOP_BOTTOM");
  if (count("onepiece") === 0) {
    if (count("top") === 0) issues.push("MISSING_TOP");
    if (count("bottom") === 0) issues.push("MISSING_BOTTOM");
  }
  if (count("shoes") === 0) issues.push("MISSING_SHOES");

  const [lo, hi] = OCCASION_RULES[ctx.occasion].formality;
  const stretched = items.some((i) => {
    const g = byId.get(i.garmentId)!;
    return g.formality < lo - 1 || g.formality > hi + 1;
  });
  const scored = scoreOutfit(ctx, items, { stretched });
  return { ...scored, issues };
}

export type SwapSuggestion = { garmentId: string; score: number; delta: number; reason: Reason | null };

/** Alternatives pour un emplacement : les autres pièces restent fixes, classement par note de la tenue obtenue. */
export function suggestSwaps(ctx: StylingContext, current: OutfitItem[], slot: Slot, limit = 8): SwapSuggestion[] {
  const base = scoreOutfit(ctx, current);
  const baseReasons = new Set(base.reasons.map((r) => r.code));
  const kept = current.filter((i) => i.slot !== slot);
  const present = new Set(current.map((i) => i.garmentId));

  const out: SwapSuggestion[] = [];
  for (const g of eligibleGarments(ctx, 1)) {
    if (g.slot !== slot || present.has(g.id)) continue;
    const scored = scoreOutfit(ctx, [...kept, { garmentId: g.id, slot }]);
    const reason = scored.reasons.find((r) => r.impact > 0 && !baseReasons.has(r.code)) ?? scored.reasons.find((r) => r.impact > 0) ?? null;
    out.push({ garmentId: g.id, score: scored.score, delta: scored.score - base.score, reason });
  }
  return out.sort((a, b) => b.score - a.score || a.garmentId.localeCompare(b.garmentId)).slice(0, limit);
}
