import { OCCASIONS, type Occasion } from "@/modules/garments/constants";

export function isOccasion(v: unknown): v is Occasion {
  return typeof v === "string" && v in OCCASIONS;
}

/** Occasion proposée par défaut : travail en semaine si le questionnaire le mentionne, sinon quotidien. */
export function defaultOccasion(date: string, answers: Record<string, unknown> = {}): Occasion {
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 = dimanche
  const weekend = dow === 0 || dow === 6;
  const chosen = Array.isArray(answers.occasions) ? (answers.occasions as string[]) : [];
  if (!weekend && chosen.includes("work_formal") && !chosen.includes("work")) return "work_formal";
  if (!weekend && chosen.includes("work")) return "work";
  return "everyday";
}

/** Occasions proposées dans le sélecteur de l'accueil, les plus courantes d'abord. */
export const QUICK_OCCASIONS: Occasion[] = ["everyday", "work", "work_formal", "date", "dinner", "party", "ceremony", "active", "travel", "home"];
