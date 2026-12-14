import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/db";
import { completeQuestionnaire, getStyleProfile, saveAnswer, skipQuestion } from "./service";
import { QUESTIONS, firstUnansweredIndex } from "./questionnaire";

let t: Awaited<ReturnType<typeof createTestDb>>;
let a: string;
let b: string;

beforeAll(async () => {
  t = await createTestDb();
  a = (await t.db.user.create({ data: { name: "A", settings: {} } })).id;
  b = (await t.db.user.create({ data: { name: "B", settings: {} } })).id;
});
afterAll(() => t.cleanup());

describe("questionnaire", () => {
  it("enregistre, reprend et valide les réponses", async () => {
    await saveAnswer(t.db, a, "styleWords", ["minimalist", "classic"]);
    await saveAnswer(t.db, a, "fitTop", "relaxed");
    const p = await getStyleProfile(t.db, a);
    expect(p.answers).toEqual({ styleWords: ["minimalist", "classic"], fitTop: "relaxed" });
    expect(firstUnansweredIndex(p.answers)).toBe(2);
  });

  it("refuse une réponse invalide ou trop longue", async () => {
    await expect(saveAnswer(t.db, a, "fitTop", "gigantic")).rejects.toThrow();
    await expect(saveAnswer(t.db, a, "styleWords", ["minimalist", "classic", "casual", "boho"])).rejects.toThrow();
    await expect(saveAnswer(t.db, a, "comfort", 9)).rejects.toThrow();
    await expect(saveAnswer(t.db, a, "nope", 1)).rejects.toThrow();
  });

  it("les réponses d'une personne n'affectent jamais l'autre", async () => {
    await saveAnswer(t.db, b, "fitTop", "slim");
    expect((await getStyleProfile(t.db, a)).answers.fitTop).toBe("relaxed");
    expect((await getStyleProfile(t.db, b)).answers.fitTop).toBe("slim");
  });

  it("passer une question ne la repose pas, et la complétion est enregistrée", async () => {
    await skipQuestion(t.db, a, "fitBottom");
    expect((await getStyleProfile(t.db, a)).answers.fitBottom).toBe("");
    await completeQuestionnaire(t.db, a);
    expect((await getStyleProfile(t.db, a)).questionnaireCompletedAt).toBeInstanceOf(Date);
    expect((await getStyleProfile(t.db, b)).questionnaireCompletedAt).toBeNull();
    expect(QUESTIONS.length).toBe(15);
  });
});
