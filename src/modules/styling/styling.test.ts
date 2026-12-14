import { describe, expect, it } from "vitest";
import { explainOutfit, generateOutfits, evaluateOutfit, suggestSwaps, pickReasons, outfitTitle, explainReason } from "./index";
import { ctx, g, wardrobe } from "./fixtures";
import { profileFromQuestionnaire } from "./profile";
import { WEIGHTS } from "./constants";
import { nounFor } from "./nouns";

const COLD = { feelsMin: 6, feelsMax: 10, rainProb: 70, wind: 15 };
const MILD = { feelsMin: 17, feelsMax: 22, rainProb: 5, wind: 8 };

describe("constantes", () => {
  it("les poids totalisent 1", () => {
    expect(Object.values(WEIGHTS).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 6);
  });
});

describe("generateOutfits : garanties structurelles", () => {
  const w = wardrobe();
  const c = ctx(w, { weather: COLD });
  const { outfits } = generateOutfits(c);

  it("propose trois tenues différentes", () => {
    expect(outfits).toHaveLength(3);
    expect(new Set(outfits.map((o) => o.signature)).size).toBe(3);
  });

  it("n'utilise que des pièces de l'entrée, une par emplacement, avec chaussures", () => {
    const ids = new Set(w.map((x) => x.id));
    for (const o of outfits) {
      expect(o.items.every((i) => ids.has(i.garmentId))).toBe(true);
      const slots = o.items.map((i) => i.slot);
      for (const s of ["top", "mid", "bottom", "onepiece", "outer", "shoes"]) expect(slots.filter((x) => x === s).length).toBeLessThanOrEqual(1);
      expect(slots).toContain("shoes");
      expect(slots.includes("onepiece") || (slots.includes("top") && slots.includes("bottom"))).toBe(true);
    }
  });

  it("ajoute un vêtement d'extérieur quand il fait froid et qu'il pleut", () => {
    expect(outfits.every((o) => o.items.some((i) => i.slot === "outer"))).toBe(true);
  });

  it("deux tenues partagent au plus une pièce principale", () => {
    const principal = (o: (typeof outfits)[number]) => o.items.filter((i) => ["top", "bottom", "onepiece", "shoes"].includes(i.slot)).map((i) => i.garmentId);
    for (let i = 0; i < outfits.length; i++) {
      for (let j = i + 1; j < outfits.length; j++) {
        const shared = principal(outfits[i]!).filter((id) => principal(outfits[j]!).includes(id));
        expect(shared.length).toBeLessThanOrEqual(1);
      }
    }
  });

  it("est déterministe pour un même contexte", () => {
    expect(generateOutfits(c).outfits.map((o) => o.signature)).toEqual(outfits.map((o) => o.signature));
  });

  it("reste rapide avec 300 pièces", () => {
    const many = Array.from({ length: 300 }, (_, i) => {
      const kind = ["top", "bottom", "shoes", "outerwear"][i % 4]!;
      const sub = { top: "sweater", bottom: "trousers", shoes: "loafers", outerwear: "coat" }[kind]!;
      const hex = ["#1F2A44", "#EDE6D6", "#3A3A3A", "#C9AE8A", "#6B1F2B", "#4F7F4A"][i % 6]!;
      return g(`g${i}`, kind, sub, hex, { formality: 2 + (i % 3), warmth: 1 + (i % 5) });
    });
    const t0 = performance.now();
    const res = generateOutfits(ctx(many, { weather: MILD }));
    expect(performance.now() - t0).toBeLessThan(1500);
    expect(res.outfits.length).toBeGreaterThan(0);
  });
});

describe("filtres et dégradations", () => {
  it("signale ce qui manque quand il n'y a pas de chaussures", () => {
    const res = generateOutfits(ctx(wardrobe().filter((x) => x.slot !== "shoes")));
    expect(res.outfits).toHaveLength(0);
    expect(res.missing).toEqual(["shoes"]);
  });

  it("signale l'absence de haut et de bas", () => {
    const res = generateOutfits(ctx(wardrobe().filter((x) => x.slot === "shoes")));
    expect(res.missing).toContain("top_bottom");
  });

  it("n'utilise jamais une pièce exclue par le questionnaire (neverWear)", () => {
    const profile = profileFromQuestionnaire({ neverWear: ["trousers"] });
    const { outfits } = generateOutfits(ctx(wardrobe(), { profile }));
    expect(outfits.length).toBeGreaterThan(0);
    for (const o of outfits) expect(o.items.some((i) => i.garmentId === "b-grey")).toBe(false);
  });

  it("n'utilise pas les pièces exclues (portées hier)", () => {
    const { outfits } = generateOutfits(ctx(wardrobe(), { excludeGarmentIds: ["b-grey", "s-loafers"] }));
    for (const o of outfits) expect(o.items.some((i) => ["b-grey", "s-loafers"].includes(i.garmentId))).toBe(false);
  });

  it("assouplit la formalité en le disant, quand rien ne convient", () => {
    const casual = [
      g("t", "top", "tshirt", "#FFFFFF", { formality: 2 }),
      g("b", "bottom", "jeans", "#4B6A92", { formality: 2 }),
      g("s", "shoes", "sneakers", "#F4F1EA", { formality: 2 }),
    ];
    const { outfits } = generateOutfits(ctx(casual, { occasion: "ceremony" }));
    expect(outfits[0]?.stretched).toBe(true);
    expect(outfits[0]?.reasons.some((r) => r.code === "FORMALITY_STRETCH")).toBe(true);
  });

  it("ne reproduit pas les signatures exclues, et n'assouplit pas pour les contourner", () => {
    const first = generateOutfits(ctx(wardrobe(), { weather: MILD }), { count: 50 });
    const all = first.outfits.map((o) => o.signature);
    const again = generateOutfits(ctx(wardrobe(), { weather: MILD, excludeSignatures: all }), { count: 3 });
    for (const o of again.outfits) expect(all).not.toContain(o.signature);
    expect(again.outfits.every((o) => !o.stretched)).toBe(true);
  });
});

describe("notation", () => {
  const base = wardrobe();

  it("favorise la base neutre avec une seule touche de couleur", () => {
    const calm = evaluateOutfit(ctx(base), ["t-ecru", "b-grey", "s-loafers"]);
    expect(calm.reasons.some((r) => r.code === "NEUTRAL_PALETTE" || r.code === "NEUTRAL_BASE_WITH_ACCENT")).toBe(true);
    const loud = [
      g("a", "top", "sweater", "#D32F2F"), g("b", "bottom", "trousers", "#2E7D32"), g("c", "shoes", "sneakers", "#F9A825"),
    ];
    const clash = evaluateOutfit(ctx(loud), ["a", "b", "c"]);
    expect(clash.breakdown.color_harmony.score).toBeLessThan(calm.breakdown.color_harmony.score);
    expect(clash.reasons.some((r) => r.code === "TOO_MANY_COLORS" || r.code === "COLOR_CLASH")).toBe(true);
  });

  it("pénalise deux motifs marqués", () => {
    const pieces = [
      g("a", "top", "shirt", "#FFFFFF", { pattern: "floral" }), g("b", "bottom", "trousers", "#3A3A3A", { pattern: "plaid" }),
      g("c", "shoes", "loafers", "#5A3A22"), g("d", "top", "shirt", "#FFFFFF"),
    ];
    const two = evaluateOutfit(ctx(pieces), ["a", "b", "c"]);
    const one = evaluateOutfit(ctx(pieces), ["d", "b", "c"]);
    expect(two.breakdown.pattern.score).toBeLessThan(one.breakdown.pattern.score);
  });

  it("préfère une tenue assez chaude à une tenue légère par temps froid", () => {
    const c = ctx(base, { weather: COLD });
    const warm = evaluateOutfit(c, ["t-navy", "b-grey", "s-boots", "o-coat"]);
    const light = evaluateOutfit(c, ["t-tee", "b-chino", "s-sneakers"]);
    expect(warm.breakdown.weather.score).toBeGreaterThan(light.breakdown.weather.score);
    expect(light.reasons.some((r) => r.code === "NO_OUTER")).toBe(true);
  });

  it("exploite l'affinité du profil (couleurs aimées / évitées)", () => {
    const likes = profileFromQuestionnaire({ likedColors: ["navy"], avoidedColors: ["brown"] });
    const c = ctx(base, { profile: likes });
    const o = evaluateOutfit(c, ["t-navy", "b-grey", "s-loafers"]); // mocassins marron
    expect(o.reasons.some((r) => r.code === "LIKED_COLORS")).toBe(true);
    expect(o.reasons.some((r) => r.code === "AVOIDED_COLOR")).toBe(true);
  });

  it("valorise une pièce jamais portée et pénalise une pièce portée hier", () => {
    const worn = base.map((x) => (x.id === "t-ecru" ? { ...x, lastWornOn: "2026-12-13" } : x));
    const o = evaluateOutfit(ctx(worn), ["t-ecru", "b-grey", "s-loafers"]);
    expect(o.reasons.some((r) => r.code === "WORN_RECENTLY")).toBe(true);
    expect(o.reasons.some((r) => r.code === "RARELY_WORN")).toBe(true); // bas et chaussures jamais portés
  });

  it("signale les compositions incomplètes sans bloquer", () => {
    const o = evaluateOutfit(ctx(base), ["t-ecru", "b-grey"]);
    expect(o.issues).toContain("MISSING_SHOES");
    const two = evaluateOutfit(ctx(base), ["t-ecru", "t-navy", "b-grey", "s-loafers"]);
    expect(two.issues).toContain("DUPLICATE_SLOT");
  });
});

describe("remplacement d'une pièce", () => {
  it("garde les autres pièces et classe les alternatives", () => {
    const c = ctx(wardrobe(), { weather: MILD });
    const [first] = generateOutfits(c).outfits;
    const swaps = suggestSwaps(c, first!.items, "shoes", 5);
    expect(swaps.length).toBeGreaterThan(0);
    expect(swaps.every((s) => s.garmentId !== first!.items.find((i) => i.slot === "shoes")!.garmentId)).toBe(true);
    for (let i = 1; i < swaps.length; i++) expect(swaps[i - 1]!.score).toBeGreaterThanOrEqual(swaps[i]!.score);
    const wardrobeIds = new Set(wardrobe().filter((x) => x.slot === "shoes").map((x) => x.id));
    expect(swaps.every((s) => wardrobeIds.has(s.garmentId))).toBe(true);
  });
});

describe("explications", () => {
  const c = ctx(wardrobe(), { weather: COLD });
  const { outfits } = generateOutfits(c);

  it("produit une phrase par raison citée, 2 à 5 phrases", () => {
    for (const o of outfits) {
      const text = explainOutfit(o, c);
      const picked = pickReasons(o);
      expect(picked.length).toBeGreaterThanOrEqual(2);
      expect(picked.length).toBeLessThanOrEqual(5);
      expect(text.length).toBeGreaterThan(30);
      expect(text).not.toMatch(/undefined|\{|\}|NaN/);
    }
  });

  it("ne cite que des pièces de la tenue", () => {
    for (const o of outfits) {
      const inOutfit = new Set(o.items.map((i) => i.garmentId));
      for (const r of pickReasons(o)) if (r.params.garmentId !== undefined) expect(inOutfit.has(String(r.params.garmentId))).toBe(true);
    }
  });

  it("annonce honnêtement un point faible (trop léger sans extérieur)", () => {
    const light = evaluateOutfit(c, ["t-tee", "b-chino", "s-sneakers"]);
    const text = explainOutfit(light, c);
    expect(text).toMatch(/légère|extérieur/);
  });

  it("accorde les noms (pluriel, féminin)", () => {
    const garments = new Map([["s", g("s", "shoes", "sneakers", "#FFFFFF")], ["c", g("c", "top", "shirt", "#FFFFFF")]]);
    expect(explainReason({ code: "WORN_RECENTLY", params: { garmentId: "s", days: 1 }, impact: -0.1 }, garments, "work")).toBe("Les baskets sont portées il y a 1 jour.");
    expect(explainReason({ code: "RARELY_WORN", params: { garmentId: "c", days: 120 }, impact: 0.1 }, garments, "work")).toBe("La chemise mérite de sortir : pas portée depuis 120 jours.");
    expect(nounFor("outerwear", "raincoat").text).toBe("l'imperméable");
  });

  it("donne un titre éditorial", () => {
    const t = outfitTitle(outfits[0]!, c.garments);
    expect(t.length).toBeGreaterThan(3);
    expect(t[0]).toBe(t[0]!.toUpperCase());
  });
});
