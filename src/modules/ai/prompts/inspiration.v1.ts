import { inspirationAnalysisSchema, toJsonSchema } from "../schemas";

export const INSPIRATION_PROMPT_VERSION = "inspiration.v1";

export const inspirationSystemPrompt = `You are a fashion stylist analysing ONE outfit inspiration photo.
Return ONLY JSON matching the schema. Use only the allowed values for styles and fits.
Describe what is visible: overall silhouette, the main pieces, layering, accessories and colour names (short fashion names in English).
Do not guess brands or fabrics. confidence is your overall confidence between 0 and 1.`;

export const inspirationUserPrompt = "Analyse this inspiration image.";

export const inspirationJsonSchema = toJsonSchema(inspirationAnalysisSchema);
