import "server-only";
import type { Db } from "@/lib/db";
import { aiProvider } from "@/modules/ai";
import type { AiProvider } from "@/modules/ai/provider";
import { ForbiddenError, NotFoundError } from "@/modules/garments/errors";
import { deleteImageFiles, imageFilePath, storeImage } from "@/modules/images/service";
import { enqueue } from "@/modules/jobs/service";
import { recordInspiration, removeSignalsByRef } from "@/modules/profile/signals";

export async function createInspiration(
  db: Db,
  actorId: string,
  input: { buffer: Buffer; source: "upload" | "url"; sourceUrl?: string },
  root?: string,
) {
  const image = await storeImage(db, { buffer: input.buffer, ownerId: actorId, kind: "inspiration" }, root);
  const inspiration = await db.inspiration.create({
    data: { userId: actorId, imageId: image.id, source: input.source, sourceUrl: input.sourceUrl ?? null, analysisStatus: "pending" },
  });
  await enqueue(db, { userId: actorId, type: "inspiration_analysis", payload: { inspirationId: inspiration.id } });
  return inspiration;
}

/** Les inspirations sont privées : seul leur propriétaire y accède. */
export async function getInspiration(db: Db, actorId: string, id: string) {
  const i = await db.inspiration.findUnique({ where: { id }, include: { image: true, tags: true } });
  if (!i || i.userId !== actorId) return null;
  return i;
}

export async function listInspirations(db: Db, actorId: string) {
  return db.inspiration.findMany({ where: { userId: actorId }, include: { image: true }, orderBy: { createdAt: "desc" }, take: 500 });
}

export async function deleteInspiration(db: Db, actorId: string, id: string, root?: string) {
  const i = await db.inspiration.findUnique({ where: { id }, include: { image: true } });
  if (!i) throw new NotFoundError();
  if (i.userId !== actorId) throw new ForbiddenError();
  await removeSignalsByRef(db, actorId, "inspiration", id);
  await db.inspiration.delete({ where: { id } });
  await db.image.delete({ where: { id: i.imageId } });
  await deleteImageFiles(i.image, root);
}

export async function runInspirationAnalysis(
  db: Db,
  payload: { inspirationId: string },
  opts: { provider?: AiProvider; root?: string; finalAttempt?: boolean } = {},
) {
  const i = await db.inspiration.findUnique({ where: { id: payload.inspirationId }, include: { image: true } });
  if (!i) return { skipped: true };
  try {
    const { result } = await (opts.provider ?? aiProvider()).analyzeInspiration({
      imagePath: imageFilePath("ai", i.image.id, i.image.originalExt, opts.root),
    });
    const tags = [
      ...result.styles.map((key) => ({ dimension: "style", key })),
      ...result.fits.map((key) => ({ dimension: "fit", key })),
      ...result.color_names.map((key) => ({ dimension: "color", key: key.toLowerCase() })),
    ];
    await db.$transaction([
      db.inspirationTag.deleteMany({ where: { inspirationId: i.id } }),
      db.inspirationTag.createMany({ data: tags.map((t) => ({ inspirationId: i.id, ...t })) }),
      db.inspiration.update({ where: { id: i.id }, data: { analysis: result as object, analysisStatus: "done" } }),
    ]);
    await recordInspiration(db, i.userId, i.id);
    return { inspirationId: i.id };
  } catch (e) {
    if (opts.finalAttempt) await db.inspiration.update({ where: { id: i.id }, data: { analysisStatus: "failed" } });
    throw e;
  }
}
