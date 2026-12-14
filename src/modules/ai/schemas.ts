import { z } from "zod";
import {
  CATEGORIES, FITS, LENGTHS, OCCASIONS, PATTERNS, SEASONS, STYLES, SUBCATEGORIES,
} from "@/modules/garments/constants";

const keys = <T extends Record<string, unknown>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const conf = z.number().min(0).max(1);

const ALL_SUBCATEGORIES = [...new Set(Object.values(SUBCATEGORIES).flatMap((s) => Object.keys(s)))] as [string, ...string[]];

export const garmentAnalysisSchema = z.object({
  multiple_items: z.boolean(),
  category: z.enum(keys(CATEGORIES)),
  subcategory: z.enum(ALL_SUBCATEGORIES),
  pattern: z.enum(keys(PATTERNS)),
  fit: z.enum(keys(FITS)).nullable(),
  length: z.enum(keys(LENGTHS)).nullable(),
  styles: z.array(z.enum(keys(STYLES))).min(1).max(3),
  formality: z.number().int().min(1).max(5),
  warmth: z.number().int().min(1).max(5),
  seasons: z.array(z.enum(keys(SEASONS))).min(1),
  occasions: z.array(z.enum(keys(OCCASIONS))).min(1),
  /** Un nom par couleur mesurée, dans l'ordre fourni (ex. « camel », « bleu marine »). */
  color_names: z.array(z.string().max(40)),
  /** Estimation visuelle uniquement — jamais une certitude. */
  material_estimate: z.string().max(60).nullable(),
  confidence: z.object({
    category: conf, subcategory: conf, pattern: conf, fit: conf, formality: conf,
    warmth: conf, seasons: conf, occasions: conf, styles: conf, material: conf,
  }),
});
export type GarmentAnalysisResult = z.infer<typeof garmentAnalysisSchema>;

export const inspirationAnalysisSchema = z.object({
  styles: z.array(z.enum(keys(STYLES))).max(3),
  silhouette: z.string().max(120),
  fits: z.array(z.enum(keys(FITS))).max(3),
  pieces: z.array(z.string().max(80)).max(8),
  layering: z.array(z.string().max(80)).max(4),
  accessories: z.array(z.string().max(60)).max(6),
  color_names: z.array(z.string().max(40)).max(6),
  confidence: conf,
});
export type InspirationAnalysisResult = z.infer<typeof inspirationAnalysisSchema>;

export function toJsonSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _ignored, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  void _ignored;
  return rest;
}

/** Champs dont la confiance est inférieure au seuil : à confirmer en priorité. */
export const LOW_CONFIDENCE = 0.6;
