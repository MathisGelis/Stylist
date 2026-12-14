import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { classifyFamily } from "./families";
import { extractColors } from "./extract";
import { deltaE, hexToRgb, labToLch, oklabToRgb, rgbToHex, rgbToOklab } from "./oklab";

const family = (hex: string) => classifyFamily(labToLch(rgbToOklab(hexToRgb(hex))));

describe("oklab", () => {
  it("aller-retour RGB ↔ OKLab", () => {
    const back = oklabToRgb(rgbToOklab({ r: 120, g: 80, b: 200 }));
    expect(Math.abs(back.r - 120) + Math.abs(back.g - 80) + Math.abs(back.b - 200)).toBeLessThanOrEqual(3);
  });
  it("hex", () => {
    expect(rgbToHex(hexToRgb("#1a2b3c"))).toBe("#1A2B3C");
  });
  it("distance nulle pour une même couleur", () => {
    const x = rgbToOklab({ r: 10, g: 20, b: 30 });
    expect(deltaE(x, x)).toBe(0);
  });
});

describe("families", () => {
  it.each([
    ["#FFFFFF", "white"], ["#111111", "black"], ["#808080", "grey"],
    ["#1F2A44", "navy"], ["#2F6DB5", "blue"], ["#C0392B", "red"],
    ["#4F7F4A", "green"], ["#C19A6B", "camel"], ["#5A3A22", "brown"],
    ["#F1E7D3", "cream"], ["#6B1F2B", "burgundy"], ["#F2C6D0", "pink"],
  ])("%s → %s", (hex, expected) => {
    expect(family(hex)).toBe(expected);
  });
});

describe("extractColors", () => {
  it("ignore le fond uni et trouve la couleur du vêtement", async () => {
    const img = await sharp({ create: { width: 300, height: 300, channels: 3, background: "#F4F4F4" } })
      .composite([{ input: { create: { width: 160, height: 200, channels: 3, background: "#1F2A44" } }, left: 70, top: 50 }])
      .png()
      .toBuffer();
    const colors = await extractColors(img);
    expect(colors[0]?.family).toBe("navy");
    expect(colors[0]?.proportion).toBeGreaterThan(0.8);
  });

  it("retourne plusieurs couleurs pour un motif bicolore", async () => {
    const stripes = Buffer.from(
      `<svg width="300" height="300" xmlns="http://www.w3.org/2000/svg"><rect width="300" height="300" fill="#F4F4F4"/>` +
        Array.from({ length: 8 }, (_, i) => `<rect x="${40 + i * 28}" y="40" width="14" height="220" fill="#1F2A44"/><rect x="${54 + i * 28}" y="40" width="14" height="220" fill="#F1E7D3"/>`).join("") +
        `</svg>`,
    );
    const colors = await extractColors(await sharp(stripes).png().toBuffer());
    const families = colors.map((c) => c.family);
    expect(families).toContain("navy");
    expect(colors.length).toBeGreaterThanOrEqual(2);
  });
});
