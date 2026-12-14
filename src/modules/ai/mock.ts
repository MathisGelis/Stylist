import { createHash } from "node:crypto";
import fs from "node:fs/promises";
import type { MeasuredColor } from "@/modules/colors/extract";
import type { AiProvider } from "./provider";
import type { GarmentAnalysisResult, InspirationAnalysisResult } from "./schemas";

const SAMPLES: Pick<GarmentAnalysisResult, "category" | "subcategory" | "fit" | "length" | "formality" | "warmth" | "styles" | "seasons" | "occasions">[] = [
  { category: "top", subcategory: "sweater", fit: "relaxed", length: null, formality: 3, warmth: 4, styles: ["minimalist", "casual"], seasons: ["autumn", "winter"], occasions: ["everyday", "work"] },
  { category: "top", subcategory: "shirt", fit: "regular", length: null, formality: 4, warmth: 2, styles: ["classic"], seasons: ["spring", "summer", "autumn"], occasions: ["work", "dinner"] },
  { category: "bottom", subcategory: "trousers", fit: "regular", length: "long", formality: 4, warmth: 3, styles: ["classic", "minimalist"], seasons: ["autumn", "winter", "spring"], occasions: ["work", "dinner"] },
  { category: "bottom", subcategory: "jeans", fit: "slim", length: "long", formality: 2, warmth: 3, styles: ["casual"], seasons: ["autumn", "winter", "spring"], occasions: ["everyday"] },
  { category: "outerwear", subcategory: "coat", fit: "tailored", length: "long", formality: 4, warmth: 5, styles: ["elegant", "classic"], seasons: ["winter"], occasions: ["work", "dinner", "everyday"] },
  { category: "shoes", subcategory: "loafers", fit: null, length: null, formality: 4, warmth: 2, styles: ["classic"], seasons: ["spring", "summer", "autumn"], occasions: ["work", "dinner"] },
  { category: "shoes", subcategory: "sneakers", fit: null, length: null, formality: 2, warmth: 2, styles: ["casual", "sporty"], seasons: ["spring", "summer", "autumn", "winter"], occasions: ["everyday", "travel"] },
  { category: "dress", subcategory: "dress", fit: "regular", length: "midi", formality: 4, warmth: 2, styles: ["romantic", "elegant"], seasons: ["spring", "summer"], occasions: ["date", "party"] },
];

/** Fournisseur factice déterministe (même image ⇒ même résultat) pour le développement et les tests. */
export class MockAiProvider implements AiProvider {
  async analyzeGarment({ imagePath, measuredColors }: { imagePath: string; measuredColors: MeasuredColor[] }) {
    const hash = createHash("sha1").update(await fs.readFile(imagePath)).digest();
    const s = SAMPLES[hash[0]! % SAMPLES.length]!;
    const result: GarmentAnalysisResult = {
      multiple_items: false,
      ...s,
      pattern: "solid",
      color_names: measuredColors.map((c) => c.family),
      material_estimate: hash[1]! % 2 ? "wool blend?" : null,
      confidence: {
        category: 0.9, subcategory: 0.7, pattern: 0.85, fit: 0.55, formality: 0.6,
        warmth: 0.6, seasons: 0.7, occasions: 0.65, styles: 0.6, material: 0.3,
      },
    };
    return { result, model: "mock", promptVersion: "mock", durationMs: 5 };
  }

  async analyzeInspiration(_input: { imagePath: string }) {
    const result: InspirationAnalysisResult = {
      styles: ["minimalist", "classic"],
      silhouette: "Long coat over a slim base, straight trousers",
      fits: ["relaxed", "regular"],
      pieces: ["long camel coat", "ivory knit", "straight grey trousers"],
      layering: ["coat over knit"],
      accessories: ["leather tote"],
      color_names: ["camel", "ivory", "grey"],
      confidence: 0.7,
    };
    return { result, model: "mock", promptVersion: "mock", durationMs: 5 };
  }

  async health() {
    return { ok: true, model: "mock" };
  }
}
