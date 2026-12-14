import { describe, expect, it } from "vitest";
import { briefSentences, gapSentence, scoreWord, whyText } from "./text";

describe("textes de conseils", () => {
  it("décrit un manque en toutes lettres", () => {
    expect(gapSentence({ occasion: "work", season: "winter", count: 2, bottleneck: "shoes" })).toBe("Pour le travail en hiver, tu as 2 tenues possibles. Il te manque surtout des chaussures.");
    expect(gapSentence({ occasion: "dinner", season: "summer", count: 1, bottleneck: "outer" })).toContain("une seule tenue possible");
    expect(gapSentence({ occasion: "work", season: "spring", count: 0, bottleneck: "top_bottom" })).toContain("aucune tenue possible");
  });

  it("une couverture déjà correcte reste une piste, pas un manque", () => {
    expect(gapSentence({ occasion: "work", season: "autumn", count: 5, bottleneck: "shoes" })).toBe("Pour le travail en automne, tu as 5 tenues possibles : des chaussures te donneraient encore plus de choix.");
    expect(gapSentence({ occasion: "dinner", season: "winter", count: 6, bottleneck: "outer" })).toContain("une pièce d'extérieur te donnerait");
  });

  it("justifie par des chiffres, signale une couleur évitée", () => {
    const v = { score: 60, newOutfits: 9, contextsImproved: 3, contextsTotal: 8, paletteCompat: 1, examples: [], duplicates: [], computedAt: "" };
    expect(whyText(v)).toBe("Ajouterait 9 tenues dans 3 contextes sur 8 analysés. Couleur en accord avec ta palette et tes goûts.");
    expect(whyText({ ...v, newOutfits: 1, contextsImproved: 1, paletteCompat: 0 })).toBe("Ajouterait 1 tenue dans 1 contexte sur 8 analysés. Une couleur que tu évites d'habitude.");
    expect(scoreWord(80)).toBe("très polyvalente");
    expect(scoreWord(5)).toBe("peu utile pour l'instant");
  });

  it("résume le dressing en phrases", () => {
    const s = briefSentences({
      gaps: [{ occasion: "work", season: "winter", count: 1, bottleneck: "shoes" }],
      underColors: [{ family: "green", count: 0 }, { family: "burgundy", count: 1 }],
      redundancies: [{ subcategory: "tshirt", family: "white", neverWorn: 2, items: [1, 2, 3, 4] }],
    });
    expect(s).toEqual([
      "Pour le travail en hiver, tu as une seule tenue possible. Il te manque surtout des chaussures.",
      "Peu ou pas de vert ou de bordeaux dans ton dressing, alors que ces couleurs te plaisent ou te flattent.",
      "4 pièces très proches : t-shirt blanc, dont 2 jamais portées.",
    ]);
  });
});
