import { describe, expect, it } from "vitest";
import { ctx, g } from "@/modules/styling/fixtures";
import { EMPTY_PROFILE } from "@/modules/styling";
import {
  bottleneckOf, buildContexts, candidateSpecs, coverageOf, findDuplicates, findGaps, paletteCompat, redundancies,
  underrepresentedColors, versatilityOf, familyCounts, type Palettes,
} from "./analysis";
import { hypothetical, specKey, specTitle, type PieceSpec } from "./spec";

const PAL: Palettes = { liked: [], avoided: [], recommended: [] };
const TODAY = "2026-12-14";

/** Dressing de travail avec UNE seule paire de chaussures décontractées : le goulot est évident. */
function workWardrobe() {
  return [
    g("t1", "top", "shirt", "#FFFFFF", { formality: 4, warmth: 2 }),
    g("t2", "top", "sweater", "#1F2A44", { formality: 3, warmth: 4 }),
    g("t3", "top", "shirt", "#B9D4EE", { formality: 4, warmth: 2 }),
    g("b1", "bottom", "trousers", "#3A3A3A", { formality: 4 }),
    g("b2", "bottom", "trousers", "#1F2A44", { formality: 4 }),
    g("b3", "bottom", "chinos", "#C9AE8A", { formality: 3 }),
    g("o1", "outerwear", "coat", "#2B2B2B", { formality: 4, warmth: 5 }),
    g("o2", "outerwear", "trench", "#B98F5E", { formality: 4, warmth: 3 }),
    g("s1", "shoes", "sneakers", "#F4F1EA", { formality: 2 }),
  ];
}

describe("manques", () => {
  const profile = EMPTY_PROFILE;
  const contexts = buildContexts(["work"], 2026);

  it("construit occasions × saisons avec la météo typique", () => {
    expect(contexts).toHaveLength(4);
    expect(contexts.find((c) => c.season === "winter")!.weather.feelsMin).toBeLessThan(5);
    expect(contexts.find((c) => c.season === "summer")!.weather.feelsMax).toBeGreaterThan(25);
  });

  it("repère le goulot : les chaussures", () => {
    const winter = contexts.find((c) => c.season === "winter")!;
    expect(bottleneckOf(winter, workWardrobe(), profile)).toEqual({ slot: "shoes", count: 1 });
  });

  it("détecte les contextes à faible couverture et les trie par gravité", () => {
    const { gaps } = findGaps(contexts, workWardrobe(), profile);
    expect(gaps.length).toBeGreaterThan(0);
    expect(gaps.every((x) => x.count <= 3 && x.bottleneck === "shoes")).toBe(true);
  });

  it("un dressing complet n'a pas de manque", () => {
    const rich = [
      ...workWardrobe(),
      g("s2", "shoes", "loafers", "#5A3A22", { formality: 4 }), g("s3", "shoes", "ankle_boots", "#1C1C1C", { formality: 3 }),
      g("s4", "shoes", "derbies", "#3B2A20", { formality: 4 }),
      g("t4", "top", "shirt", "#EDE6D6", { formality: 4 }), g("t5", "top", "sweater", "#8A8A8A", { formality: 3 }),
      g("b4", "bottom", "trousers", "#5A3A22", { formality: 4 }),
    ];
    const { gaps, coverage } = findGaps(contexts, rich, profile);
    expect(gaps.length).toBeLessThan(findGaps(contexts, workWardrobe(), profile).gaps.length);
    expect([...coverage.values()].every((n) => n >= 3)).toBe(true);
  });
});

describe("suggestions et polyvalence", () => {
  const profile = EMPTY_PROFILE;
  const contexts = buildContexts(["work"], 2026);
  const garments = workWardrobe();
  const { gaps, coverage } = findGaps(contexts, garments, profile);

  it("propose des types de pièces qui répondent au goulot, hors suggestions écartées", () => {
    const specs = candidateSpecs(gaps, garments, PAL, new Set());
    expect(specs.length).toBeGreaterThan(0);
    expect(specs.every((s) => s.category === "shoes")).toBe(true);
    const dropped = new Set([specKey(specs[0]!)]);
    expect(candidateSpecs(gaps, garments, PAL, dropped).map(specKey)).not.toContain(specKey(specs[0]!));
  });

  it("de nouvelles chaussures débloquent des tenues : score élevé, justifié par des tenues réelles", () => {
    const spec: PieceSpec = { category: "shoes", subcategory: "loafers", colorFamily: "brown", formality: 4, warmth: 2 };
    const v = versatilityOf(spec, garments, profile, contexts, PAL, TODAY, coverage);
    expect(v.score).toBeGreaterThan(35);
    expect(v.newOutfits).toBeGreaterThan(0);
    expect(v.contextsImproved).toBeGreaterThan(0);
    expect(v.examples.length).toBeGreaterThan(0);
    const hypId = `hyp:${specKey(spec)}`;
    const real = new Set(garments.map((x) => x.id));
    for (const ex of v.examples) {
      expect(ex.garmentIds).toContain(hypId); // chaque exemple contient bien la pièce évaluée
      for (const id of ex.garmentIds) expect(id === hypId || real.has(id)).toBe(true); // et uniquement des pièces réelles
    }
  });

  it("une pièce redondante vaut moins qu'une pièce qui comble un manque, et est signalée comme doublon", () => {
    const useful: PieceSpec = { category: "shoes", subcategory: "loafers", colorFamily: "brown", formality: 4, warmth: 2 };
    const redundant: PieceSpec = { category: "top", subcategory: "shirt", colorFamily: "white", formality: 4, warmth: 2 };
    const vu = versatilityOf(useful, garments, profile, contexts, PAL, TODAY, coverage);
    const vr = versatilityOf(redundant, garments, profile, contexts, PAL, TODAY, coverage);
    expect(vu.score).toBeGreaterThan(vr.score);
    expect(vr.duplicates).toContain("t1");
    expect(vu.duplicates).toEqual([]);
  });

  it("la compatibilité de palette : couleur évitée = 0, neutre = élevé", () => {
    expect(paletteCompat("red", { liked: [], avoided: ["red"], recommended: ["red"] })).toBe(0);
    expect(paletteCompat("navy", { liked: ["navy"], avoided: [], recommended: ["navy"] })).toBe(1);
    expect(paletteCompat("navy", PAL)).toBe(0.7);
    expect(paletteCompat("purple", { liked: [], avoided: [], recommended: ["blue"] })).toBe(0.3);
  });

  it("une couleur évitée fait baisser le score à gain égal", () => {
    const spec: PieceSpec = { category: "shoes", subcategory: "loafers", colorFamily: "brown", formality: 4, warmth: 2 };
    const ok = versatilityOf(spec, garments, profile, contexts, PAL, TODAY, coverage);
    const bad = versatilityOf(spec, garments, profile, contexts, { ...PAL, avoided: ["brown"] }, TODAY, coverage);
    expect(bad.score).toBeLessThan(ok.score);
  });

  it("reste raisonnable en temps pour un grand dressing", () => {
    const many = Array.from({ length: 150 }, (_, i) => {
      const kind = ["top", "bottom", "shoes", "outerwear"][i % 4]!;
      const sub = { top: "sweater", bottom: "trousers", shoes: "loafers", outerwear: "coat" }[kind]!;
      return g(`m${i}`, kind, sub, ["#1F2A44", "#EDE6D6", "#3A3A3A", "#C9AE8A", "#6B1F2B", "#4F7F4A"][i % 6]!, { formality: 2 + (i % 3), warmth: 1 + (i % 5) });
    });
    const ctxs = buildContexts(["work", "everyday"], 2026);
    const t0 = performance.now();
    const gp = findGaps(ctxs, many, profile);
    const specs = candidateSpecs(gp.gaps, many, PAL, new Set());
    for (const s of specs.slice(0, 6)) versatilityOf(s, many, profile, ctxs.slice(0, 6), PAL, TODAY, gp.coverage);
    expect(performance.now() - t0).toBeLessThan(15_000);
  });
});

describe("couleurs et redondances", () => {
  it("couleurs aimées ou recommandées quasi absentes", () => {
    const gs = [g("a", "top", "sweater", "#1F2A44"), g("b", "top", "shirt", "#1F2A44")];
    const under = underrepresentedColors(gs, { liked: ["red", "navy"], avoided: ["pink"], recommended: ["green", "pink"] });
    expect(under.map((x) => x.family).sort()).toEqual(["green", "red"]);
    expect(under.every((x) => x.count === 0)).toBe(true);
    expect(familyCounts(gs).navy).toBe(2);
  });

  it("groupe les pièces quasi identiques et compte celles jamais portées", () => {
    const gs = [
      g("w1", "top", "tshirt", "#FFFFFF", { formality: 2 }), g("w2", "top", "tshirt", "#FDFDFD", { formality: 2 }),
      g("w3", "top", "tshirt", "#FAFAFA", { formality: 2 }), g("w4", "top", "tshirt", "#FFFFFF", { formality: 2 }),
      g("n1", "top", "tshirt", "#1F2A44", { formality: 2 }), g("n2", "top", "sweater", "#1F2A44", { formality: 3 }),
    ];
    const groups = redundancies(gs, { w1: 5, w2: 0, w3: 0, w4: 1 });
    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ subcategory: "tshirt", neverWorn: 2 });
    expect(groups[0]!.garmentIds).toHaveLength(4);
  });

  it("deux pièces ne sont pas une redondance, sauf si elles dorment toutes les deux", () => {
    const pair = [g("a", "top", "shirt", "#FFFFFF"), g("b", "top", "shirt", "#FEFEFE")];
    expect(redundancies(pair, { a: 3, b: 3 })).toEqual([]);
    expect(redundancies(pair, { a: 0, b: 3 })).toHaveLength(1);
  });

  it("repère les doublons d'une pièce candidate", () => {
    const gs = [g("x", "shoes", "loafers", "#5A3A22", { formality: 4 }), g("y", "shoes", "sneakers", "#5A3A22", { formality: 2 })];
    expect(findDuplicates({ category: "shoes", subcategory: "loafers", colorFamily: "brown", colorHex: "#5C3C24", formality: 4, warmth: 2 }, gs)).toEqual(["x"]);
  });

  it("titres de pièces hypothétiques, et pièce hypothétique sans bonus de nouveauté", () => {
    const spec: PieceSpec = { category: "shoes", subcategory: "loafers", colorFamily: "brown", formality: 4, warmth: 2 };
    expect(specTitle(spec)).toBe("Mocassins · Marron");
    const h = hypothetical(spec, EMPTY_PROFILE, TODAY);
    expect(h.createdOn).toBe(TODAY);
    expect(h.slot).toBe("shoes");
  });

  it("couverture : monotone quand on ajoute une pièce", () => {
    const c = buildContexts(["work"], 2026)[0]!;
    const base = workWardrobe();
    const before = coverageOf(c, base, EMPTY_PROFILE);
    const after = coverageOf(c, [...base, g("s9", "shoes", "loafers", "#5A3A22", { formality: 4 })], EMPTY_PROFILE);
    expect(after).toBeGreaterThanOrEqual(before);
    void ctx;
  });
});
