import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/db";
import { enqueue, MAX_ATTEMPTS, recoverStuckJobs, retryJob, runNextJob } from "./service";

let t: Awaited<ReturnType<typeof createTestDb>>;
let userId: string;

beforeAll(async () => {
  t = await createTestDb();
  userId = (await t.db.user.create({ data: { name: "A", settings: {} } })).id;
});
afterAll(() => t.cleanup());

describe("file de jobs", () => {
  it("exécute un job avec succès", async () => {
    const job = await enqueue(t.db, { userId, type: "garment_analysis", payload: { x: 1 } });
    const ran = await runNextJob(t.db, { garment_analysis: async () => ({ ok: true }) });
    expect(ran).toBe(true);
    const after = await t.db.aiJob.findUniqueOrThrow({ where: { id: job.id } });
    expect(after.status).toBe("done");
    expect(after.result).toEqual({ ok: true });
  });

  it("retourne false quand la file est vide", async () => {
    expect(await runNextJob(t.db, {})).toBe(false);
  });

  it("réessaie puis marque failed avec un message lisible", async () => {
    const job = await enqueue(t.db, { userId, type: "garment_analysis", payload: {} });
    const handlers = { garment_analysis: async () => { throw new Error("Ollama injoignable"); } };
    for (let i = 0; i < MAX_ATTEMPTS; i++) await runNextJob(t.db, handlers);
    const after = await t.db.aiJob.findUniqueOrThrow({ where: { id: job.id } });
    expect(after.status).toBe("failed");
    expect(after.attempts).toBe(MAX_ATTEMPTS);
    expect(after.error).toContain("Ollama injoignable");

    expect(await retryJob(t.db, job.id, userId)).toBe(true);
    expect((await t.db.aiJob.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("queued");
    await t.db.aiJob.delete({ where: { id: job.id } });
  });

  it("reprend les jobs restés en cours après un redémarrage", async () => {
    const job = await enqueue(t.db, { userId, type: "garment_analysis", payload: {} });
    await t.db.aiJob.update({ where: { id: job.id }, data: { status: "running" } });
    expect(await recoverStuckJobs(t.db)).toBe(1);
    expect((await t.db.aiJob.findUniqueOrThrow({ where: { id: job.id } })).status).toBe("queued");
    await runNextJob(t.db, { garment_analysis: async () => ({}) });
  });

  it("traite dans l'ordre d'arrivée", async () => {
    const order: number[] = [];
    await enqueue(t.db, { userId, type: "garment_analysis", payload: { n: 1 } });
    await enqueue(t.db, { userId, type: "garment_analysis", payload: { n: 2 } });
    const h = { garment_analysis: async (j: { payload: unknown }) => { order.push((j.payload as { n: number }).n); } };
    await runNextJob(t.db, h);
    await runNextJob(t.db, h);
    expect(order).toEqual([1, 2]);
  });

  it("un utilisateur ne peut pas relancer le job d'un autre", async () => {
    const other = await t.db.user.create({ data: { name: "B", settings: {} } });
    const job = await enqueue(t.db, { userId, type: "garment_analysis", payload: {} });
    await t.db.aiJob.update({ where: { id: job.id }, data: { status: "failed" } });
    expect(await retryJob(t.db, job.id, other.id)).toBe(false);
  });
});
