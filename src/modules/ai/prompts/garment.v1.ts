import { CATEGORIES, SUBCATEGORIES } from "@/modules/garments/constants";
import type { MeasuredColor } from "@/modules/colors/extract";
import { garmentAnalysisSchema, toJsonSchema } from "../schemas";

export const GARMENT_PROMPT_VERSION = "garment.v1";

const taxonomy = Object.entries(SUBCATEGORIES)
  .map(([cat, subs]) => `- ${cat}: ${Object.keys(subs).join(", ")}`)
  .join("\n");

export const garmentSystemPrompt = `You are a precise fashion cataloguing assistant. You see ONE garment photo.
Return ONLY JSON matching the schema. Use only the allowed values.
For every field, give a confidence between 0 and 1 (be honest: use low values when unsure).
Never claim a fabric with certainty: "material_estimate" is a visual guess; set material confidence <= 0.5 unless a care label is clearly readable. Use null when you cannot tell.
If several garments are visible, describe the most prominent one and set "multiple_items": true.
Measured dominant colours (from pixels) are provided: give each one a short fashion colour name in English, in the same order. Do not invent hex codes.
Scales: formality 1 (lounge) to 5 (formal); warmth 1 (very light) to 5 (very warm).
Allowed categories and subcategories:
${taxonomy}
Categories: ${Object.keys(CATEGORIES).join(", ")}.`;

export function garmentUserPrompt(colors: MeasuredColor[]): string {
  const list = colors.map((c, i) => `${i + 1}. ${c.hex} (${Math.round(c.proportion * 100)}%)`).join("\n");
  return `Measured colours, most dominant first:\n${list || "none"}\nAnalyse the garment.`;
}

export const garmentJsonSchema = toJsonSchema(garmentAnalysisSchema);
