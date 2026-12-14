import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/db";
import { WEIGHTS, scoreOutfit } from "@/modules/styling";
import { ctx, g, wardrobe } from "@/modules/styling/fixtures";
import { EMPTY_PROFILE } from "@/modules/styling";
import { buildEngineProfile } from "./engine-profile";
import { setPinned } from "./signals";
import { describeUsage, learnWeights, MIN_SAMPLES, type UsageSample } from "./usage";
import { getUsageLearning } from "./usage-service";

/** Générateur pseudo-aléatoire déterministe. */
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

function samples(n: number, seed = 1, f: (r: () => number, i: number) => UsageSample): UsageSample[] {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => f(r, i));
}

describe("apprentissage des poids selon l'usage", () => {
  const informative = (n: number, seed = 1) =>
    samples(n, seed, (r, i) => {
      const outcome = i % 2 === 0 ? 1 : -1;
      return { outcome, components: { color_harmony: outcome * 0.6 + (r() - 0.5) * 0.4, formality: (r() - 0.5) * 2, weather: 0.3 } };
    });

  it("aucun ajustement sans assez de tenues, ni sans tenues aimées ET écartées", () => {
    expect(learnWeights(informative(MIN_SAMPLES - 1)).active).toBe(false);
    expect(learnWeights(informative(MIN_SAMPLES - 1)).multipliers).toEqual({});
    const onlyLikes = informative(30).map((s) => ({ ...s, outcome: 1 as const }));
    expect(learnWeights(onlyLikes).active).toBe(false);
  });

  it("monte le poids du critère corrélé à ce qui est aimé, sans toucher les autres, et reste borné", () => {
    const r = learnWeights(informative(60));
    expect(r.active).toBe(true);
    expect(r.multipliers.color_harmony!).toBeGreaterThan(1.2);
    expect(r.multipliers.color_harmony!).toBeLessThanOrEqual(1.3);
    expect(Math.abs(r.multipliers.formality! - 1)).toBeLessThan(0.12); // bruit
    expect(r.multipliers.weather).toBe(1); // composante constante : aucune information
    for (const m of Object.values(r.multipliers)) { expect(m).toBeGreaterThanOrEqual(0.7); expect(m).toBeLessThanOrEqual(1.3); }
  });

  it("baisse le poids d'un critère associé à ce qui est écarté", () => {
    const flipped = informative(60).map((s) => ({ ...s, outcome: (s.outcome === 1 ? -1 : 1) as 1 | -1 }));
    const m = learnWeights(flipped).multipliers.color_harmony!;
    expect(m).toBeLessThan(0.8);
    expect(m).toBeGreaterThanOrEqual(0.7);
  });

  it("la confiance croît avec le nombre de tenues", () => {
    const few = learnWeights(informative(14, 3)).multipliers.color_harmony!;
    const many = learnWeights(informative(60, 3)).multipliers.color_harmony!;
    expect(many - 1).toBeGreaterThan(few - 1);
  });

  it("décrit ce qui marche pour la personne, en phrases", () => {
    const lines = describeUsage(learnWeights(informative(60)));
    expect(lines[0]).toBe("Les harmonies de couleurs pèsent beaucoup dans tes choix.");
    expect(describeUsage(learnWeights([]))).toEqual([]);
  });
});

describe("effet sur le moteur", () => {
  const pieces = ["t-navy", "b-grey", "s-loafers"];
  const w = wardrobe();
  const base = ctx(w, { occasion: "work" });
  const items = pieces.map((id) => ({ garmentId: id, slot: w.find((x) => x.id === id)!.slot }));

  it("les poids ajustés restent normalisés à 1", () => {
    const o = scoreOutfit({ ...base, profile: { ...EMPTY_PROFILE, weightMultipliers: { color_harmony: 1.3, formality: 0.7, novelty: 1.2 } } }, items);
    expect(Object.values(o.breakdown).reduce((s, c) => s + c.weight, 0)).toBeCloseTo(1, 9);
    expect(o.breakdown.color_harmony.weight).toBeGreaterThan(WEIGHTS.color_harmony);
    expect(o.breakdown.formality.weight).toBeLessThan(WEIGHTS.formality);
  });

  it("sans multiplicateurs, le comportement de base est inchangé", () => {
    const a = scoreOutfit(base, items);
    const b = scoreOutfit({ ...base, profile: { ...EMPTY_PROFILE, weightMultipliers: {} } }, items);
    expect(b.score).toBe(a.score);
    expect(a.breakdown.color_harmony.weight).toBeCloseTo(WEIGHTS.color_harmony, 9);
  });

  it("peut changer le classement de deux tenues, sans jamais changer les pièces possibles", () => {
    const g1 = [g("x1", "top", "sweater", "#1F2A44"), g("x2", "bottom", "trousers", "#3A3A3A"), g("x3", "shoes", "loafers", "#5A3A22")];
    const o1 = scoreOutfit({ ...base, garments: g1 }, g1.map((x) => ({ garmentId: x.id, slot: x.slot })));
    const o2 = scoreOutfit({ ...base, garments: g1, profile: { ...EMPTY_PROFILE, weightMultipliers: { color_harmony: 1.3 } } }, g1.map((x) => ({ garmentId: x.id, slot: x.slot })));
    expect(o2.items.map((i) => i.garmentId).sort()).toEqual(o1.items.map((i) => i.garmentId).sort());
  });
});

describe("usage en base : personnel et réversible", () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let a: string;
  let b: string;
  beforeAll(async () => {
    t = await createTestDb();
    a = (await t.db.user.create({ data: { name: "A", settings: {} } })).id;
    b = (await t.db.user.create({ data: { name: "B", settings: {} } })).id;
    const r = rng(7);
    for (let i = 0; i < 40; i++) {
      const liked = i % 2 === 0;
      const o = await t.db.outfit.create({
        data: {
          userId: a, origin: "suggestion", forDate: "2026-11-01", occasion: "work", score: 0.5, explanation: "x", signature: `s${i}`, engineVersion: "engine.v3",
          status: "proposed", scoreBreakdown: { components: { color_harmony: (liked ? 0.6 : -0.6) + (r() - 0.5) * 0.4, formality: (r() - 0.5) * 2 } },
        },
      });
      await t.db.outfitFeedback.create({ data: { outfitId: o.id, userId: a, rating: liked ? 1 : -1, reasons: [] } });
    }
  });
  afterAll(() => t.cleanup());

  it("apprend pour A, rien pour B", async () => {
    const ra = await getUsageLearning(t.db, a);
    expect(ra.result.active).toBe(true);
    expect(ra.result.n).toBe(40);
    expect(ra.result.multipliers.color_harmony!).toBeGreaterThan(1.2);
    const rb = await getUsageLearning(t.db, b);
    expect(rb.result.active).toBe(false);
    expect((await buildEngineProfile(t.db, b)).weightMultipliers).toEqual({});
  });

  it("alimente le profil du moteur, et se désactive d'un geste", async () => {
    expect((await buildEngineProfile(t.db, a)).weightMultipliers.color_harmony!).toBeGreaterThan(1.2);
    await setPinned(t.db, a, { usageOff: true });
    expect((await getUsageLearning(t.db, a)).enabled).toBe(false);
    expect((await buildEngineProfile(t.db, a)).weightMultipliers).toEqual({});
    await setPinned(t.db, a, { usageOff: false });
    expect((await buildEngineProfile(t.db, a)).weightMultipliers.color_harmony!).toBeGreaterThan(1.2);
  });
});
