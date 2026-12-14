import { z } from "zod";
import { COLOR_FAMILIES, OCCASIONS, STYLES, SUBCATEGORIES } from "@/modules/garments/constants";

export const QUESTIONNAIRE_VERSION = 1;

type Base = { id: string; title: string; hint?: string };
export type Question =
  | (Base & { kind: "multi"; options: [string, string][]; max?: number; display?: "chips" | "swatches" })
  | (Base & { kind: "single"; options: [string, string][] })
  | (Base & { kind: "scale"; labels: readonly [string, string, string, string, string] });

const entries = (o: Record<string, string>): [string, string][] => Object.entries(o);

export const QUESTIONS: Question[] = [
  { id: "styleWords", kind: "multi", max: 3, title: "Trois mots pour ton style", hint: "Choisis jusqu'à trois styles qui te ressemblent.", options: entries(STYLES) },
  { id: "fitTop", kind: "single", title: "Pour le haut, tu préfères…", options: [["slim", "Ajusté"], ["regular", "Droit"], ["relaxed", "Ample"], ["any", "Ça dépend"]] },
  { id: "fitBottom", kind: "single", title: "Pour le bas, tu préfères…", options: [["slim", "Ajusté"], ["regular", "Droit"], ["relaxed", "Ample"], ["any", "Ça dépend"]] },
  { id: "likedColors", kind: "multi", display: "swatches", title: "Les couleurs que tu aimes porter", hint: "Autant que tu veux.", options: entries(COLOR_FAMILIES) },
  { id: "avoidedColors", kind: "multi", display: "swatches", title: "Les couleurs que tu évites", options: entries(COLOR_FAMILIES) },
  { id: "patterns", kind: "single", title: "Les motifs", options: [["none", "Plutôt aucun"], ["subtle", "Discrets"], ["bold", "Volontiers"]] },
  { id: "formalityWeek", kind: "scale", title: "En semaine, ton niveau habituel", labels: ["Détente", "Décontracté", "Intermédiaire", "Soigné", "Habillé"] },
  { id: "formalityWeekend", kind: "scale", title: "Le week-end", labels: ["Détente", "Décontracté", "Intermédiaire", "Soigné", "Habillé"] },
  { id: "occasions", kind: "multi", max: 4, title: "Tes occasions les plus fréquentes", hint: "Jusqu'à quatre.", options: entries(OCCASIONS) },
  { id: "comfort", kind: "scale", title: "Confort ou allure ?", hint: "Où te places-tu quand il faut choisir ?", labels: ["Confort avant tout", "Plutôt confort", "Équilibre", "Plutôt allure", "Allure avant tout"] },
  { id: "neverWear", kind: "multi", title: "Ce que tu ne portes jamais", options: [["shorts", "Shorts"], ["skirt", "Jupes"], ["heels", "Talons"], ["tie", "Cravates"], ["hat", "Chapeaux"], ["sandals", "Sandales"], ["jumpsuit", "Combinaisons"], ["sweatshirt", "Sweats"]] },
  { id: "accessories", kind: "multi", title: "Les accessoires que tu portes", options: [["jewelry", "Bijoux"], ["belt", "Ceinture"], ["bag", "Sac"], ["scarf", "Écharpe"], ["hat", "Chapeau"], ["sunglasses", "Lunettes"], ["watch", "Montre"]] },
  { id: "layering", kind: "single", title: "Les superpositions", options: [["like", "J'aime"], ["neutral", "Indifférent"], ["avoid", "Je les évite"]] },
  { id: "shoes", kind: "multi", title: "Tes chaussures habituelles", options: entries(SUBCATEGORIES.shoes) },
  { id: "goals", kind: "multi", max: 3, title: "Ce que tu veux apprendre", hint: "Jusqu'à trois.", options: [["color", "Oser la couleur"], ["elegance", "Être plus élégant·e"], ["simplify", "Simplifier mes matins"], ["layering", "Mieux superposer"], ["wardrobe", "Mieux utiliser mon dressing"]] },
];

/** Valide une réponse selon la définition de la question. Lance ZodError si invalide. */
export function answerSchema(q: Question): z.ZodType<string | string[] | number> {
  const allowed = q.kind === "scale" ? null : new Set(q.options.map(([v]) => v));
  switch (q.kind) {
    case "scale":
      return z.number().int().min(1).max(5);
    case "single":
      return z.string().refine((v) => allowed!.has(v), "Choix invalide");
    case "multi":
      return z
        .array(z.string().refine((v) => allowed!.has(v), "Choix invalide"))
        .max(q.max ?? 99)
        .transform((a) => [...new Set(a)]);
  }
}

export type Answers = Record<string, string | string[] | number>;

export function firstUnansweredIndex(answers: Answers): number {
  const i = QUESTIONS.findIndex((q) => !(q.id in answers));
  return i === -1 ? QUESTIONS.length : i;
}

export function labelFor(q: Question, value: string | string[] | number): string {
  if (q.kind === "scale") return q.labels[(value as number) - 1] ?? "";
  const label = (v: string) => q.options.find(([k]) => k === v)?.[1] ?? v;
  return Array.isArray(value) ? value.map(label).join(", ") : label(value as string);
}
