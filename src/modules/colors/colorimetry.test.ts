import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { estimateFromAnswers, estimateFromMeasurements, estimateFromTraits, fuse, rankSeasons, traitsOf, type ColorAnswers } from "./colorimetry";
import { measurePhoto } from "./measure";
import { SEASONS, SEASON_BY_KEY } from "./seasons";
import { colorNameToFamily } from "./names";

const WARM_DEEP: ColorAnswers = { skin: "tan", hair: "dark_brown", eyes: "brown", sun: "tans", jewelry: "gold", veins: "green", white: "ivory" };
const COOL_LIGHT: ColorAnswers = { skin: "very_light", hair: "blond", eyes: "blue", sun: "burns", jewelry: "silver", veins: "blue", white: "pure" };

describe("saisons", () => {
  it("12 familles, palettes valides", () => {
    expect(SEASONS).toHaveLength(12);
    for (const s of SEASONS) {
      expect(s.colors.length).toBeGreaterThanOrEqual(10);
      for (const [, hex] of s.colors) expect(hex).toMatch(/^#[0-9A-F]{6}$/i);
    }
    expect(SEASON_BY_KEY.deep_autumn.group).toBe("autumn");
  });
});

describe("questionnaire", () => {
  it("profil chaud et foncé → famille d'automne ou de printemps chaud", () => {
    const e = estimateFromAnswers(WARM_DEEP)!;
    expect(e.temp).toBeGreaterThan(0.5);
    expect(e.depth).toBeGreaterThan(0.6);
    const best = rankSeasons(e)[0]!.season;
    expect(["deep_autumn", "warm_autumn"]).toContain(best);
    expect(traitsOf(e).undertone).toBe("warm");
  });

  it("profil froid et clair → famille d'été", () => {
    const e = estimateFromAnswers(COOL_LIGHT)!;
    expect(e.temp).toBeLessThan(-0.5);
    expect(e.depth).toBeLessThan(0.3);
    expect(["light_summer", "cool_summer"]).toContain(rankSeasons(e)[0]!.season);
  });

  it("refuse d'estimer avec moins de trois réponses", () => {
    expect(estimateFromAnswers({ skin: "light", hair: "blond" })).toBeNull();
  });

  it("le choix manuel par axes retombe sur une famille cohérente", () => {
    const e = estimateFromTraits({ undertone: "cool", value: "deep", chroma: "bright" });
    expect(["deep_winter", "cool_winter", "bright_winter"]).toContain(rankSeasons(e)[0]!.season);
  });
});

describe("fusion et confiance", () => {
  const q = estimateFromAnswers(WARM_DEEP)!;
  const photoAgree = { estimate: { temp: 0.8, depth: 0.7, clarity: 0.4, contrast: 0.5 }, flags: [] as string[] };

  it("questionnaire seul : jamais mieux que « moyenne »", () => {
    const f = fuse(q, null)!;
    expect(f.confidence).toBe("medium");
    expect(f.sources).toEqual(["questionnaire"]);
    expect(fuse(estimateFromAnswers({ skin: "light", hair: "blond", eyes: "blue" })!, null)!.confidence).toBe("low");
  });

  it("deux sources concordantes et propres : confiance élevée", () => {
    expect(fuse(q, photoAgree)!.confidence).toBe("high");
  });

  it("désaccord ou défauts de photo : confiance abaissée, avec une note honnête", () => {
    const disagree = fuse(q, { estimate: { temp: -0.8, depth: 0.2, clarity: 0.5, contrast: 0.3 }, flags: [] })!;
    expect(disagree.confidence).toBe("low");
    expect(disagree.notes.join(" ")).toMatch(/pas dans le même sens/);
    const flagged = fuse(q, { ...photoAgree, flags: ["white_reference_too_dark"] })!;
    expect(flagged.confidence).not.toBe("high");
  });

  it("photo seule : confiance faible", () => {
    expect(fuse(null, photoAgree)!.confidence).toBe("low");
    expect(fuse(null, null)).toBeNull();
  });
});

describe("mesure sur photo", () => {
  async function photo(whiteHex: string, skinHex: string) {
    const disc = (hex: string, cx: number, cy: number) => `<circle cx="${cx}" cy="${cy}" r="30" fill="${hex}"/>`;
    const svg = `<svg width="400" height="400" xmlns="http://www.w3.org/2000/svg"><rect width="400" height="400" fill="#777"/>${disc(whiteHex, 60, 60)}${disc(skinHex, 200, 200)}${disc("#3B2A20", 200, 80)}${disc("#6B4A32", 320, 200)}</svg>`;
    return sharp(Buffer.from(svg)).png().toBuffer();
  }
  const points = { white: { x: 0.15, y: 0.15 }, skin: { x: 0.5, y: 0.5 }, hair: { x: 0.5, y: 0.2 }, eye: { x: 0.8, y: 0.5 } };

  it("mesure sans défaut quand la référence est blanche et bien exposée", async () => {
    const r = await measurePhoto(await photo("#F2F2F2", "#D9A98A"), points);
    expect(r.flags).toEqual([]);
    expect(r.measurements.skin.l).toBeGreaterThan(0.6);
    expect(r.measurements.hair.l).toBeLessThan(0.4);
  });

  it("corrige une dominante chaude grâce à la référence blanche", async () => {
    // Même peau, éclairée par une lumière jaune : la référence blanche devient jaune aussi.
    const neutral = await measurePhoto(await photo("#F2F2F2", "#D9A98A"), points);
    const warmCast = await measurePhoto(await photo("#F2E4B8", "#D9A060"), points); // dominante jaune marquée
    expect(Math.abs(warmCast.measurements.skin.h - neutral.measurements.skin.h)).toBeLessThan(25);
  });

  it("signale une référence sombre ou surexposée", async () => {
    expect((await measurePhoto(await photo("#808080", "#D9A98A"), points)).flags).toContain("white_reference_too_dark");
    expect((await measurePhoto(await photo("#FFFFFF", "#D9A98A"), points)).flags).toContain("white_reference_overexposed");
  });

  it("transforme des mesures en estimation sur les trois axes", () => {
    const e = estimateFromMeasurements({ skin: { l: 0.75, c: 0.06, h: 60 }, hair: { l: 0.25, c: 0.03, h: 50 }, eye: { l: 0.35, c: 0.04, h: 50 } });
    expect(e.depth).toBeGreaterThan(0.3);
    expect(e.contrast).toBeGreaterThan(0.4);
  });
});

describe("noms de couleurs", () => {
  it.each([["ivory", "cream"], ["Navy blue", "navy"], ["terracotta", "orange"], ["bordeaux", "burgundy"], ["olive green", "khaki"], ["camel", "camel"], ["charcoal", "grey"]])("%s → %s", (name, fam) => {
    expect(colorNameToFamily(name)).toBe(fam);
  });
  it("inconnu → null", () => expect(colorNameToFamily("xyzzy")).toBeNull());
});
