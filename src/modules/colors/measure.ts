import sharp from "sharp";
import { labToLch, rgbToOklab } from "./oklab";
import type { Lch, Measurements } from "./colorimetry";

export type Point = { x: number; y: number }; // coordonnées normalisées 0..1
export type Points = { skin: Point; hair: Point; eye: Point; white: Point };
export type MeasureResult = { measurements: Measurements; flags: string[] };

const median = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;

/** Médiane RVB dans un disque autour d'un point. */
function sample(data: Buffer, w: number, h: number, ch: number, p: Point, radius: number): [number, number, number] {
  const cx = Math.round(p.x * (w - 1)), cy = Math.round(p.y * (h - 1));
  const rs: number[] = [], gs: number[] = [], bs: number[] = [];
  for (let y = Math.max(0, cy - radius); y <= Math.min(h - 1, cy + radius); y++) {
    for (let x = Math.max(0, cx - radius); x <= Math.min(w - 1, cx + radius); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > radius ** 2) continue;
      const i = (y * w + x) * ch;
      rs.push(data[i]!); gs.push(data[i + 1]!); bs.push(data[i + 2]!);
    }
  }
  return [median(rs), median(gs), median(bs)];
}

/**
 * Mesure peau, cheveux, iris et référence blanche. La balance des blancs est corrigée à partir de la référence
 * (gains par canal). Les défauts détectés sont renvoyés pour abaisser la confiance.
 */
export async function measurePhoto(input: string | Buffer, points: Points): Promise<MeasureResult> {
  const { data, info } = await sharp(input).rotate().resize({ width: 800, height: 800, fit: "inside", withoutEnlargement: true }).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const radius = Math.max(4, Math.round(Math.min(info.width, info.height) * 0.02));
  const at = (p: Point) => sample(data, info.width, info.height, info.channels, p, radius);

  const white = at(points.white);
  const whiteMean = (white[0] + white[1] + white[2]) / 3;
  const flags: string[] = [];
  if (whiteMean < 150) flags.push("white_reference_too_dark");
  if (white.every((c) => c >= 250)) flags.push("white_reference_overexposed");
  const whiteChroma = labToLch(rgbToOklab({ r: white[0], g: white[1], b: white[2] })).c;
  if (whiteChroma > 0.08) flags.push("white_reference_not_white");

  const gains = white.map((c) => whiteMean / Math.max(c, 1));
  const corrected = (p: Point): Lch => {
    const [r, g, b] = at(p);
    const rgb = { r: Math.min(255, r * gains[0]!), g: Math.min(255, g * gains[1]!), b: Math.min(255, b * gains[2]!) };
    const { l, c, h } = labToLch(rgbToOklab(rgb));
    return { l, c, h };
  };
  const skin = corrected(points.skin), hair = corrected(points.hair), eye = corrected(points.eye);
  if (skin.l < 0.3) flags.push("skin_too_dark_to_measure");
  if (skin.l > 0.97) flags.push("skin_overexposed");
  return { measurements: { skin, hair, eye }, flags };
}

export const FLAG_TEXT: Record<string, string> = {
  white_reference_too_dark: "La feuille blanche est trop sombre : la photo manque de lumière.",
  white_reference_overexposed: "La feuille blanche est surexposée : les couleurs sont délavées.",
  white_reference_not_white: "Le point choisi pour la référence n'est pas assez blanc.",
  skin_too_dark_to_measure: "La peau est trop sombre sur la photo pour être mesurée.",
  skin_overexposed: "La peau est surexposée sur la photo.",
};
