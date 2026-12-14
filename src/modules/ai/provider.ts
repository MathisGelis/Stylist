import type { MeasuredColor } from "@/modules/colors/extract";
import type { GarmentAnalysisResult, InspirationAnalysisResult } from "./schemas";

export type AnalysisMeta = { model: string; promptVersion: string; durationMs: number };

export interface AiProvider {
  analyzeGarment(input: { imagePath: string; measuredColors: MeasuredColor[] }): Promise<{ result: GarmentAnalysisResult } & AnalysisMeta>;
  analyzeInspiration(input: { imagePath: string }): Promise<{ result: InspirationAnalysisResult } & AnalysisMeta>;
  health(): Promise<{ ok: boolean; model: string; detail?: string }>;
}

export class AiUnavailableError extends Error {}
