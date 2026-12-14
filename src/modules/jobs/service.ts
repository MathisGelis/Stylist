import "server-only";
import type { Db } from "@/lib/db";

export type JobType = "garment_analysis" | "inspiration_analysis" | "candidate_analysis";
export type JobRecord = { id: string; userId: string; type: string; payload: unknown; attempts: number };
export type JobHandler = (job: JobRecord) => Promise<unknown>;
export type JobHandlers = Partial<Record<JobType, JobHandler>>;

export const MAX_ATTEMPTS = 3; // 1 exécution + 2 nouvelles tentatives

export async function enqueue(db: Db, input: { userId: string; type: JobType; payload: Record<string, unknown> }) {
  return db.aiJob.create({ data: { userId: input.userId, type: input.type, payload: input.payload as object, status: "queued" } });
}

/** Les jobs restés `running` après un arrêt du processus repartent en file. */
export async function recoverStuckJobs(db: Db): Promise<number> {
  const { count } = await db.aiJob.updateMany({ where: { status: "running" }, data: { status: "queued", startedAt: null } });
  return count;
}

/** Prend le plus ancien job en file (réservation atomique) et l'exécute. Retourne false s'il n'y en a pas. */
export async function runNextJob(db: Db, handlers: JobHandlers): Promise<boolean> {
  const next = await db.aiJob.findFirst({ where: { status: "queued" }, orderBy: { createdAt: "asc" } });
  if (!next) return false;

  const claimed = await db.aiJob.updateMany({
    where: { id: next.id, status: "queued" },
    data: { status: "running", startedAt: new Date(), attempts: { increment: 1 } },
  });
  if (claimed.count === 0) return true; // pris par un autre passage

  const attempts = next.attempts + 1;
  const handler = handlers[next.type as JobType];
  try {
    if (!handler) throw new Error(`Aucun gestionnaire pour le job « ${next.type} ».`);
    const result = await handler({ id: next.id, userId: next.userId, type: next.type, payload: next.payload, attempts });
    await db.aiJob.update({
      where: { id: next.id },
      data: { status: "done", result: (result ?? {}) as object, error: null, finishedAt: new Date() },
    });
  } catch (e) {
    const message = (e as Error).message.slice(0, 500);
    const final = attempts >= MAX_ATTEMPTS;
    await db.aiJob.update({
      where: { id: next.id },
      data: final
        ? { status: "failed", error: message, finishedAt: new Date() }
        : { status: "queued", error: message, startedAt: null },
    });
  }
  return true;
}

export async function getJobForUser(db: Db, jobId: string, userId: string) {
  return db.aiJob.findFirst({
    where: { id: jobId, userId },
    select: { id: true, type: true, status: true, error: true, attempts: true },
  });
}

/** Relance un job échoué (action manuelle de l'utilisateur). */
export async function retryJob(db: Db, jobId: string, userId: string): Promise<boolean> {
  const { count } = await db.aiJob.updateMany({
    where: { id: jobId, userId, status: "failed" },
    data: { status: "queued", attempts: 0, error: null, finishedAt: null },
  });
  return count > 0;
}
