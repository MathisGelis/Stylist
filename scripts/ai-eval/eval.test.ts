import { describe, expect, it } from "vitest";
import { Tally, scorePrediction, validateTruth } from "./lib";
import { ARTICLE_MAP, SUBCATEGORY_MAP, buildPublicSample, parseCsv } from "./public-lib";

describe("fichier de référence", () => {
  const disk = new Set(["a.jpg", "b.jpg"]);
  it("accepte des champs facultatifs absents", () => {
    expect(validateTruth({ "a.jpg": { category: "top" }, "b.jpg": { category: "shoes", subcategory: "loafers" } }, disk)).toEqual([]);
  });
  it("signale les fautes de frappe et les photos manquantes", () => {
    const errs = validateTruth({ "a.jpg": { category: "top", subcategory: "sweatter" }, "c.jpg": { category: "top" }, "b.jpg": { category: "shirt" } }, disk);
    expect(errs).toHaveLength(3);
    expect(errs.join("\n")).toMatch(/sweatter/);
    expect(errs.join("\n")).toMatch(/introuvable/);
    expect(errs.join("\n")).toMatch(/catégorie invalide/);
  });
  it("valide formalité et saisons quand elles sont renseignées", () => {
    expect(validateTruth({ "a.jpg": { category: "top", formality: 9 } }, disk)).toHaveLength(1);
    expect(validateTruth({ "a.jpg": { category: "top", seasons: [] } }, disk)).toHaveLength(1);
    expect(validateTruth({ "a.jpg": { category: "top", seasons: ["monsoon"] } }, disk)).toHaveLength(1);
  });
});

describe("notation", () => {
  const pred = { category: "top", subcategory: "sweater", pattern: "solid", formality: 3, seasons: ["autumn", "winter"] };
  it("ne note que les champs renseignés", () => {
    expect(scorePrediction(pred, { category: "top" })).toEqual({ category: true });
    expect(scorePrediction(pred, { category: "top", subcategory: "cardigan" })).toEqual({ category: true, subcategory: false });
  });
  it("tolère ±1 sur la formalité, F1 sur les saisons", () => {
    const o = scorePrediction(pred, { category: "top", formality: 4, seasons: ["winter"] });
    expect(o.formality).toBe(true);
    expect(o.seasonsF1).toBeCloseTo(2 * 0.5 * 1 / 1.5, 6);
    expect(scorePrediction(pred, { category: "top", formality: 5 }).formality).toBe(false);
  });
  it("les pourcentages ont chacun leur propre dénominateur", () => {
    const t = new Tally();
    t.add("subcategory", true); t.add("subcategory", false); t.add("category", true); t.add("category", undefined);
    expect(t.pct("subcategory")).toBe("50 % (2)");
    expect(t.pct("category")).toBe("100 % (1)");
    expect(t.pct("pattern")).toBe("non noté");
  });
});

describe("jeu public", () => {
  const csv = [
    "id,gender,masterCategory,subCategory,articleType,baseColour,season,year,usage,productDisplayName",
    ...Array.from({ length: 12 }, (_, i) => `${100 + i},Men,Apparel,Topwear,Tshirts,Blue,Summer,2012,Casual,"Tee, number ${i}"`),
    ...Array.from({ length: 6 }, (_, i) => `${200 + i},Men,Footwear,Shoes,Casual Shoes,Black,Fall,2012,Casual,Shoe ${i}`),
    ...Array.from({ length: 4 }, (_, i) => `${300 + i},Women,Apparel,Bottomwear,Jeans,Blue,Winter,2013,Casual,Jean ${i}`),
    "400,Women,Personal Care,Lips,Lipstick,Red,Summer,2013,Casual,Lip",
    "401,Men,Apparel,Topwear,Shirts,White,Summer,2013,Formal,Shirt, with, extra, commas",
    "402,Men,Apparel,Topwear",
  ].join("\n");
  const rows = parseCsv(csv);

  it("lit les guillemets et tolère les virgules en trop", () => {
    expect(rows[1]![9]).toBe("Tee, number 0");
    expect(rows.at(-2)!.length).toBeGreaterThan(rows[0]!.length);
  });

  it("construit un échantillon varié, reproductible, sans types inconnus ni images absentes", () => {
    const missing = new Set(["103.jpg"]);
    const opts = { n: 9, seed: 3, imageExists: (f: string) => !missing.has(f) };
    const a = buildPublicSample(rows, opts), b = buildPublicSample(rows, opts);
    expect(Object.keys(a.truth)).toEqual(Object.keys(b.truth));
    expect(Object.keys(a.truth)).toHaveLength(9);
    expect(a.skipped).toEqual({ unmapped: 1, missingImage: 1 });
    expect(a.truth["103.jpg"]).toBeUndefined();
    expect(a.truth["400.jpg"]).toBeUndefined();
    // Équilibre : chaque type est représenté (3 groupes → 3 photos chacun), pas 9 t-shirts.
    expect(new Set(Object.keys(a.perGroup)).size).toBeGreaterThanOrEqual(3);
    expect(Math.max(...Object.values(a.perGroup))).toBeLessThanOrEqual(4);
  });

  it("les types ambigus ne donnent que la catégorie", () => {
    const s = buildPublicSample(rows, { n: 100, imageExists: () => true });
    expect(s.truth["200.jpg"]).toEqual({ category: "shoes" });
    expect(s.truth["300.jpg"]).toEqual({ category: "bottom", subcategory: "jeans" });
  });

  it("refuse un fichier qui n'est pas styles.csv", () => {
    expect(() => buildPublicSample(parseCsv("a,b\n1,2"), { n: 3, imageExists: () => true })).toThrow(/styles\.csv/);
  });

  it("sans articleType, se rabat sur la sous-catégorie (grossière) et accepte hauts ET vestes pour Topwear", () => {
    const csv2 = parseCsv(["id,subCategory,gender", "1,Topwear,Men", "2,Topwear,Men", "3,Bottomwear,Men", "4,Shoes,Men", "5,Fragrance,Men"].join("\n"));
    const s = buildPublicSample(csv2, { n: 10, imageExists: () => true });
    expect(Object.keys(s.truth).sort()).toEqual(["1.jpg", "2.jpg", "3.jpg", "4.jpg"]);
    expect(s.truth["1.jpg"]).toEqual({ category: "top", categoryAlso: ["outerwear"] });
    expect(s.skipped.unmapped).toBe(1);
    const pred = { category: "outerwear", subcategory: "coat", pattern: "solid", formality: 3, seasons: ["winter"] };
    expect(scorePrediction(pred, s.truth["1.jpg"]!).category).toBe(true);
    expect(scorePrediction({ ...pred, category: "shoes" }, s.truth["1.jpg"]!).category).toBe(false);
  });

  it("toutes les entrées de la table de correspondance sont valides pour notre taxonomie", () => {
    const disk = new Set(["x.jpg"]);
    for (const [type, m] of Object.entries({ ...ARTICLE_MAP, ...SUBCATEGORY_MAP })) expect(validateTruth({ "x.jpg": m }, disk), type).toEqual([]);
  });
});
