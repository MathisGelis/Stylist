import { z } from "zod";
import {
  AVAILABILITIES, CATEGORIES, FITS, LENGTHS, OCCASIONS, PATTERNS, SEASONS, STYLES, SUBCATEGORIES,
} from "./constants";

const keys = <T extends Record<string, unknown>>(o: T) => Object.keys(o) as [keyof T & string, ...(keyof T & string)[]];
const emptyToNull = (v: unknown) => (typeof v === "string" && v.trim() === "" ? null : v);
const optText = (max: number) => z.preprocess(emptyToNull, z.string().trim().max(max).nullable()).optional();

export const hexSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/);

export const garmentPatchSchema = z
  .object({
    category: z.enum(keys(CATEGORIES)),
    subcategory: z.string().nullable(),
    pattern: z.enum(keys(PATTERNS)).nullable(),
    fit: z.enum(keys(FITS)).nullable(),
    length: z.enum(keys(LENGTHS)).nullable(),
    formality: z.number().int().min(1).max(5).nullable(),
    warmth: z.number().int().min(1).max(5).nullable(),
    materialLabel: optText(80),
    brand: optText(60),
    size: optText(20),
    notes: optText(500),
    favorite: z.boolean(),
    seasons: z.array(z.enum(keys(SEASONS))),
    occasions: z.array(z.enum(keys(OCCASIONS))),
    styles: z.array(z.enum(keys(STYLES))).max(3),
    colors: z.array(z.object({ hex: hexSchema, name: z.string().trim().max(40).nullable().optional() })).min(1).max(3),
  })
  .partial()
  .superRefine((v, ctx) => {
    if (v.category && v.subcategory && !(v.subcategory in SUBCATEGORIES[v.category])) {
      ctx.addIssue({ code: "custom", path: ["subcategory"], message: "Sous-catégorie incompatible avec la catégorie." });
    }
  });
export type GarmentPatch = z.infer<typeof garmentPatchSchema>;

export const availabilitySchema = z.enum(keys(AVAILABILITIES));
