import { describe, expect, it } from "vitest";
import { ctx, g } from "./fixtures";
import { evaluateOutfit, explainPair, generateDuos, generateOutfits, pairOutfits, pairTitle, scorePair, type EngineGarment } from "./index";

const map = (gs: EngineGarment[]) => new Map(gs.map((x) => [x.id, x]));
const outfit = (gs: EngineGarment[], ids: string[]) => evaluateOutfit(ctx(gs, { occasion: "dinner" }), ids);

describe("harmonie d'un duo", () => {
  it("une base neutre commune vaut mieux que deux accents qui s'opposent", () => {
    const gs = [
      g("a-top", "top", "sweater", "#1F2A44"), g("a-bot", "bottom", "trousers", "#3A3A3A"), g("a-sh", "shoes", "loafers", "#5A3A22"),
      g("b-top", "top", "shirt", "#EDE6D6"), g("b-bot", "bottom", "trousers", "#1F2A44"), g("b-sh", "shoes", "ankle_boots", "#1C1C1C"),
      g("c-top", "top", "shirt", "#D32F2F"), g("c-bot", "bottom", "trousers", "#2E7D32"), g("c-sh", "shoes", "loafers", "#F9A825"),
    ];
    const a = outfit(gs, ["a-top", "a-bot", "a-sh"]);
    const calm = scorePair(a, outfit(gs, ["b-top", "b-bot", "b-sh"]), map(gs));
    const loud = scorePair(a, outfit(gs, ["c-top", "c-bot", "c-sh"]), map(gs));
    expect(calm.reasons.some((r) => r.code === "SHARED_BASE")).toBe(true);
    expect(loud.reasons.some((r) => r.code === "TOO_COLORFUL" || r.code === "CLASH")).toBe(true);
    expect(calm.score).toBeGreaterThan(loud.score);
  });

  it("repère un écho de couleur d'accent entre les deux tenues", () => {
    const gs = [
      g("a-top", "top", "shirt", "#2F6DB5"), g("a-bot", "bottom", "trousers", "#3A3A3A"), g("a-sh", "shoes", "loafers", "#1C1C1C"),
      g("b-top", "top", "sweater", "#EDE6D6"), g("b-bot", "bottom", "trousers", "#1F2A44"), g("b-sh", "shoes", "loafers", "#5A3A22"),
    ];
    const p = scorePair(outfit(gs, ["a-top", "a-bot", "a-sh"]), outfit(gs, ["b-top", "b-bot", "b-sh"]), map(gs));
    // B est entièrement neutre : pas d'écho possible.
    expect(p.reasons.some((r) => r.code === "ECHO")).toBe(false);
    const withAccent = [...gs, g("b-top2", "top", "shirt", "#4B7BB5")];
    const p2 = scorePair(outfit(withAccent, ["a-top", "a-bot", "a-sh"]), outfit(withAccent, ["b-top2", "b-bot", "b-sh"]), map(withAccent));
    expect(p2.reasons.some((r) => r.code === "ECHO")).toBe(true);
  });

  it("pénalise l'uniforme (mêmes pièces, mêmes couleurs, aux mêmes places)", () => {
    const gs = [
      g("a-top", "top", "shirt", "#FFFFFF"), g("a-bot", "bottom", "chinos", "#C9AE8A"), g("a-sh", "shoes", "loafers", "#5A3A22"),
      g("b-top", "top", "shirt", "#FFFFFF"), g("b-bot", "bottom", "chinos", "#C9AE8A"), g("b-sh", "shoes", "loafers", "#1C1C1C"),
      g("d-top", "top", "sweater", "#1F2A44"), g("d-bot", "bottom", "trousers", "#3A3A3A"), g("d-sh", "shoes", "ankle_boots", "#1C1C1C"),
    ];
    const a = outfit(gs, ["a-top", "a-bot", "a-sh"]);
    const twin = scorePair(a, outfit(gs, ["b-top", "b-bot", "b-sh"]), map(gs));
    const varied = scorePair(a, outfit(gs, ["d-top", "d-bot", "d-sh"]), map(gs));
    expect(twin.reasons.some((r) => r.code === "UNIFORM")).toBe(true);
    expect(twin.components.color).toBeLessThan(varied.components.color);
  });

  it("signale un grand écart d'habillé et valorise l'alignement", () => {
    const gs = [
      g("a-top", "top", "shirt", "#FFFFFF", { formality: 5 }), g("a-bot", "bottom", "trousers", "#3A3A3A", { formality: 5 }), g("a-sh", "shoes", "loafers", "#1C1C1C", { formality: 5 }),
      g("b-top", "top", "tshirt", "#1F2A44", { formality: 1 }), g("b-bot", "bottom", "jeans", "#4B6A92", { formality: 1 }), g("b-sh", "shoes", "sneakers", "#F4F1EA", { formality: 1 }),
      g("c-top", "top", "shirt", "#B9D4EE", { formality: 4 }), g("c-bot", "bottom", "trousers", "#1F2A44", { formality: 5 }), g("c-sh", "shoes", "derbies", "#5A3A22", { formality: 4 }),
    ];
    const a = outfit(gs, ["a-top", "a-bot", "a-sh"]);
    expect(scorePair(a, outfit(gs, ["b-top", "b-bot", "b-sh"]), map(gs)).reasons.some((r) => r.code === "FORMALITY_GAP")).toBe(true);
    expect(scorePair(a, outfit(gs, ["c-top", "c-bot", "c-sh"]), map(gs)).reasons.some((r) => r.code === "FORMALITY_ALIGNED")).toBe(true);
  });

  it("styles : un style commun ou voisin est reconnu", () => {
    const gs = [
      g("a-top", "top", "shirt", "#FFFFFF", { styles: ["classic"] }), g("a-bot", "bottom", "trousers", "#3A3A3A", { styles: ["classic"] }), g("a-sh", "shoes", "loafers", "#1C1C1C", { styles: ["classic"] }),
      g("b-top", "top", "sweater", "#1F2A44", { styles: ["minimalist"] }), g("b-bot", "bottom", "trousers", "#1F2A44", { styles: ["minimalist"] }), g("b-sh", "shoes", "loafers", "#5A3A22", { styles: ["minimalist"] }),
      g("c-top", "top", "tshirt", "#1F2A44", { styles: ["boho"] }), g("c-bot", "bottom", "skirt", "#C9AE8A", { styles: ["boho"] }), g("c-sh", "shoes", "sandals", "#5A3A22", { styles: ["boho"] }),
    ];
    const a = outfit(gs, ["a-top", "a-bot", "a-sh"]);
    expect(scorePair(a, outfit(gs, ["b-top", "b-bot", "b-sh"]), map(gs)).reasons.some((r) => r.code === "STYLE_NEIGHBOURS")).toBe(true);
    expect(scorePair(a, outfit(gs, ["c-top", "c-bot", "c-sh"]), map(gs)).components.style).toBe(0);
  });
});

describe("formation des duos", () => {
  // Deux dressings, avec trois pièces partagées (mêmes identifiants des deux côtés).
  const shared = [g("s-coat", "outerwear", "coat", "#2B2B2B", { warmth: 5, formality: 4 }), g("s-loafers", "shoes", "loafers", "#5A3A22", { formality: 4 }), g("s-trousers", "bottom", "trousers", "#3A3A3A", { formality: 4 })];
  const mine = [
    g("m1", "top", "sweater", "#1F2A44", { warmth: 4 }), g("m2", "top", "shirt", "#FFFFFF", { formality: 4, warmth: 2 }), g("m3", "top", "sweater", "#EDE6D6", { warmth: 4 }),
    g("mb1", "bottom", "chinos", "#C9AE8A"), g("ms1", "shoes", "ankle_boots", "#1C1C1C", { formality: 3 }),
  ];
  const theirs = [
    g("t1", "top", "shirt", "#B9D4EE", { formality: 4, warmth: 2 }), g("t2", "top", "sweater", "#8A8A8A", { warmth: 4 }), g("t3", "top", "shirt", "#EDE6D6", { formality: 4, warmth: 2 }),
    g("tb1", "bottom", "trousers", "#1F2A44", { formality: 4 }), g("ts1", "shoes", "derbies", "#3B2A20", { formality: 4 }),
  ];
  const weather = { feelsMin: 6, feelsMax: 10, rainProb: 20, wind: 8 };
  const ca = ctx([...mine, ...shared], { occasion: "dinner", weather });
  const cb = ctx([...theirs, ...shared], { occasion: "dinner", weather });
  const all = map([...mine, ...theirs, ...shared]);
  const { pairs } = generateDuos(ca, cb, all, { count: 3 });

  it("forme des duos, sans jamais mettre la même pièce des deux côtés", () => {
    expect(pairs.length).toBeGreaterThan(0);
    for (const p of pairs) {
      const idsA = new Set(p.a.items.map((i) => i.garmentId));
      expect(p.b.items.every((i) => !idsA.has(i.garmentId))).toBe(true);
    }
  });

  it("pairOutfits accepte aussi des listes déjà générées", () => {
    const out = pairOutfits(generateOutfits(ca, { count: 5 }).outfits, generateOutfits(cb, { count: 5 }).outfits, all, 2);
    for (const p of out) expect(new Set([...p.a.items, ...p.b.items].map((i) => i.garmentId)).size).toBe(p.a.items.length + p.b.items.length);
  });

  it("chaque tenue vient du dressing de la bonne personne, et le total pondère 35/35/30", () => {
    const own = (ids: Set<string>, o: { items: { garmentId: string }[] }) => o.items.every((i) => ids.has(i.garmentId));
    const aIds = new Set(ca.garments.map((x) => x.id)), bIds = new Set(cb.garments.map((x) => x.id));
    for (const p of pairs) {
      expect(own(aIds, p.a)).toBe(true);
      expect(own(bIds, p.b)).toBe(true);
      expect(p.total).toBeCloseTo(0.35 * p.a.score + 0.35 * p.b.score + 0.3 * p.pair.score, 10);
    }
  });

  it("les duos retenus sont différents d'au moins deux pièces principales de chaque côté", () => {
    const principal = (o: { items: { slot: string; garmentId: string }[] }) => o.items.filter((i) => ["top", "bottom", "onepiece", "shoes"].includes(i.slot)).map((i) => i.garmentId);
    for (let i = 0; i < pairs.length; i++) for (let j = i + 1; j < pairs.length; j++) {
      expect(principal(pairs[i]!.a).filter((id) => principal(pairs[j]!.a).includes(id)).length).toBeLessThanOrEqual(1);
      expect(principal(pairs[i]!.b).filter((id) => principal(pairs[j]!.b).includes(id)).length).toBeLessThanOrEqual(1);
    }
  });

  it("une pièce partagée indispensable (le seul manteau) ne sert qu'à une personne : l'autre a une tenue sans, avec pénalité météo assumée", () => {
    const aCoat = pairs.filter((p) => p.a.items.some((i) => i.garmentId === "s-coat")).length;
    const bCoat = pairs.filter((p) => p.b.items.some((i) => i.garmentId === "s-coat")).length;
    expect(aCoat + bCoat).toBeLessThanOrEqual(pairs.length);
    for (const p of pairs) expect(p.a.items.some((i) => i.garmentId === "s-coat") && p.b.items.some((i) => i.garmentId === "s-coat")).toBe(false);
  });

  it("signale quand l'un des deux n'a pas de tenue possible", () => {
    const empty = ctx(mine.filter((x) => x.slot !== "shoes"), { occasion: "dinner", weather });
    const res = generateDuos(empty, cb, all);
    expect(res.pairs).toEqual([]);
    expect(res.missingA).toContain("shoes");
    expect(res.missingB).toEqual([]);
  });

  it("exclut les duos déjà vus", () => {
    const seen = new Set(pairs.map((p) => `${p.a.signature}|${p.b.signature}`));
    const again = generateDuos(ca, cb, all, { count: 3, excludeKeys: seen }).pairs;
    for (const p of again) expect(seen.has(`${p.a.signature}|${p.b.signature}`)).toBe(false);
  });

  it("explique le duo du point de vue de chacun, sans texte creux", () => {
    const p = pairs[0]!;
    const asA = explainPair(p.pair.reasons, { viewer: "a", nameA: "Alex", nameB: "Camille" });
    const asB = explainPair(p.pair.reasons, { viewer: "b", nameA: "Alex", nameB: "Camille" });
    expect(asA.length).toBeGreaterThan(20);
    expect(asA + asB).not.toMatch(/undefined|NaN|\{|\}/);
    const echo = { code: "ECHO" as const, params: { c1: "terracotta", s1: "a", c2: "rouille", s2: "b" }, impact: 0.6 };
    expect(explainPair([echo], { viewer: "a", nameA: "Alex", nameB: "Camille" })).toBe("Le terracotta de ta tenue fait écho au rouille de la tenue de Camille.");
    expect(explainPair([echo], { viewer: "b", nameA: "Alex", nameB: "Camille" })).toBe("Le terracotta de la tenue de Alex fait écho au rouille de ta tenue.");
    expect(pairTitle([{ code: "SHARED_BASE", params: { color: "marine" }, impact: 0.5 }], { viewer: "a", nameA: "A", nameB: "B" })).toBe("Une base de marine");
    expect(pairTitle([], { viewer: "a", nameA: "Alex", nameB: "Camille" })).toBe("Alex & Camille");
  });
});
