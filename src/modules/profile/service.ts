import "server-only";
import type { Db } from "@/lib/db";
import { QUESTIONNAIRE_VERSION, QUESTIONS, answerSchema, type Answers } from "./questionnaire";

type Stored = { answers?: Answers };

export async function getStyleProfile(db: Db, userId: string) {
  const profile = await db.styleProfile.upsert({
    where: { userId },
    create: { userId, questionnaire: {}, derived: {}, pinned: {} },
    update: {},
  });
  const answers = ((profile.questionnaire ?? {}) as Stored).answers ?? {};
  return { ...profile, answers };
}

/** Enregistre une réponse (sauvegarde automatique). Ne concerne jamais que le profil de l'acteur. */
export async function saveAnswer(db: Db, actorId: string, questionId: string, value: unknown) {
  const q = QUESTIONS.find((x) => x.id === questionId);
  if (!q) throw new Error("Question inconnue.");
  const parsed = answerSchema(q).parse(value);
  const { answers } = await getStyleProfile(db, actorId);
  const next = { ...answers, [questionId]: parsed };
  await db.styleProfile.update({
    where: { userId: actorId },
    data: { questionnaire: { version: QUESTIONNAIRE_VERSION, answers: next } },
  });
}

/** Une question « passée » est enregistrée vide pour ne pas être reposée à la reprise. */
export async function skipQuestion(db: Db, actorId: string, questionId: string) {
  const q = QUESTIONS.find((x) => x.id === questionId);
  if (!q) throw new Error("Question inconnue.");
  const { answers } = await getStyleProfile(db, actorId);
  if (questionId in answers) return;
  const empty = q.kind === "multi" ? [] : q.kind === "single" ? "" : 3;
  await db.styleProfile.update({
    where: { userId: actorId },
    data: { questionnaire: { version: QUESTIONNAIRE_VERSION, answers: { ...answers, [questionId]: empty } } },
  });
}

export async function completeQuestionnaire(db: Db, actorId: string) {
  await getStyleProfile(db, actorId);
  await db.styleProfile.update({ where: { userId: actorId }, data: { questionnaireCompletedAt: new Date() } });
  const { syncQuestionnaireSignals } = await import("./signals");
  await syncQuestionnaireSignals(db, actorId);
}
