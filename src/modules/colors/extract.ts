import sharp from "sharp";
import {
  deltaE, labToLch, oklabToRgb, rgbToHex, rgbToOklab, type Lab,
} from "./oklab";
import { classifyFamily, isNeutralFamily } from "./families";
import type { ColorFamily } from "@/modules/garments/constants";

export type MeasuredColor = {
  hex: string;
  l: number;
  c: number;
  h: number;
  family: ColorFamily;
  isNeutral: boolean;
  proportion: number;
  rank: number;
};

const SIZE = 128;
const K = 5;
const BACKGROUND_DELTA = 0.08;
const MERGE_DELTA = 0.05;
const MIN_PROPORTION = 0.08;

function kmeans(points: Lab[], k: number): { center: Lab; count: number }[] {
  // Initialisation déterministe : farthest-point à partir du point le plus proche de la moyenne.
  const mean = points.reduce((acc, p) => ({ L: acc.L + p.L / points.length, a: acc.a + p.a / points.length, b: acc.b + p.b / points.length }), { L: 0, a: 0, b: 0 });
  let first = points[0]!;
  let best = Infinity;
  for (const p of points) {
    const d = deltaE(p, mean);
    if (d < best) { best = d; first = p; }
  }
  const centers: Lab[] = [first];
  while (centers.length < Math.min(k, points.length)) {
    let far = points[0]!;
    let farD = -1;
    for (const p of points) {
      const d = Math.min(...centers.map((c) => deltaE(p, c)));
      if (d > farD) { farD = d; far = p; }
    }
    if (farD < 0.01) break;
    centers.push(far);
  }
  let assign = new Array<number>(points.length).fill(0);
  for (let iter = 0; iter < 12; iter++) {
    const sums = centers.map(() => ({ L: 0, a: 0, b: 0, n: 0 }));
    assign = points.map((p) => {
      let bi = 0, bd = Infinity;
      centers.forEach((c, i) => {
        const d = deltaE(p, c);
        if (d < bd) { bd = d; bi = i; }
      });
      const s = sums[bi]!;
      s.L += p.L; s.a += p.a; s.b += p.b; s.n++;
      return bi;
    });
    sums.forEach((s, i) => {
      if (s.n > 0) centers[i] = { L: s.L / s.n, a: s.a / s.n, b: s.b / s.n };
    });
  }
  const counts = centers.map(() => 0);
  assign.forEach((i) => counts[i]!++);
  return centers.map((center, i) => ({ center, count: counts[i]! })).filter((c) => c.count > 0);
}

/** Pixels (OKLab) du vêtement : fond uni retiré, sinon zone centrale. */
function garmentPixels(data: Buffer, channels: number): Lab[] {
  const all: Lab[] = [];
  const at = (x: number, y: number) => {
    const i = (y * SIZE + x) * channels;
    return rgbToOklab({ r: data[i]!, g: data[i + 1]!, b: data[i + 2]! });
  };
  const border: Lab[] = [];
  for (let i = 0; i < SIZE; i++) {
    border.push(at(i, 0), at(i, SIZE - 1), at(0, i), at(SIZE - 1, i));
  }
  const med = (vals: number[]) => vals.sort((p, q) => p - q)[Math.floor(vals.length / 2)]!;
  const bg: Lab = { L: med(border.map((p) => p.L)), a: med(border.map((p) => p.a)), b: med(border.map((p) => p.b)) };

  const kept: Lab[] = [];
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const p = at(x, y);
      all.push(p);
      if (deltaE(p, bg) >= BACKGROUND_DELTA) kept.push(p);
    }
  }
  if (kept.length >= all.length * 0.15) return kept;

  // Fond non détecté ou vêtement presque invisible : zone centrale (60 %).
  const lo = Math.floor(SIZE * 0.2), hi = Math.ceil(SIZE * 0.8);
  const center: Lab[] = [];
  for (let y = lo; y < hi; y++) for (let x = lo; x < hi; x++) center.push(at(x, y));
  return center;
}

export async function extractColors(input: string | Buffer): Promise<MeasuredColor[]> {
  const { data, info } = await sharp(input)
    .rotate()
    .resize(SIZE, SIZE, { fit: "fill" })
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const pixels = garmentPixels(data, info.channels);
  const clusters = kmeans(pixels, K);

  // Fusion des centres proches.
  const merged: { center: Lab; count: number }[] = [];
  for (const c of clusters.sort((p, q) => q.count - p.count)) {
    const near = merged.find((m) => deltaE(m.center, c.center) < MERGE_DELTA);
    if (near) {
      const n = near.count + c.count;
      near.center = {
        L: (near.center.L * near.count + c.center.L * c.count) / n,
        a: (near.center.a * near.count + c.center.a * c.count) / n,
        b: (near.center.b * near.count + c.center.b * c.count) / n,
      };
      near.count = n;
    } else merged.push({ ...c });
  }

  const total = merged.reduce((s, m) => s + m.count, 0);
  const kept = merged
    .map((m) => ({ ...m, proportion: m.count / total }))
    .filter((m, i) => i === 0 || m.proportion >= MIN_PROPORTION)
    .sort((p, q) => q.proportion - p.proportion);
  const keptTotal = kept.reduce((s, m) => s + m.proportion, 0);

  return kept.map((m, rank) => {
    const lch = labToLch(m.center);
    const family = classifyFamily(lch);
    return {
      hex: rgbToHex(oklabToRgb(m.center)),
      l: lch.l, c: lch.c, h: lch.h,
      family,
      isNeutral: isNeutralFamily(family),
      proportion: m.proportion / keptTotal,
      rank,
    };
  });
}
