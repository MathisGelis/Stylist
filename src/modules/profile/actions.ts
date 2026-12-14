"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { completeQuestionnaire, saveAnswer, skipQuestion } from "./service";

type R = { ok: true } | { ok: false; error: string };

export async function saveAnswerAction(questionId: string, value: unknown): Promise<R> {
  const actor = await requireActor();
  try {
    await saveAnswer(db(), actor.id, z.string().parse(questionId), value);
    return { ok: true };
  } catch (e) {
    return { ok: false, error: e instanceof z.ZodError ? "Réponse invalide." : "Enregistrement impossible." };
  }
}

export async function skipQuestionAction(questionId: string): Promise<R> {
  const actor = await requireActor();
  try {
    await skipQuestion(db(), actor.id, z.string().parse(questionId));
    return { ok: true };
  } catch {
    return { ok: false, error: "Enregistrement impossible." };
  }
}

export async function completeQuestionnaireAction(): Promise<R> {
  const actor = await requireActor();
  await completeQuestionnaire(db(), actor.id);
  revalidatePath("/discover/style");
  revalidatePath("/discover");
  return { ok: true };
}
