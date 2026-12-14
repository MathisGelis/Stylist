import "server-only";
import type { Db } from "@/lib/db";
import { extractColors } from "@/modules/colors/extract";
import { classifyFamily, isNeutralFamily } from "@/modules/colors/families";
import { hexToRgb, labToLch, rgbToOklab } from "@/modules/colors/oklab";
import { imageFilePath, storeImage } from "@/modules/images/service";
import { enqueue } from "@/modules/jobs/service";
import type { Availability, FieldSources } from "./constants";
import { ForbiddenError, NotFoundError } from "./errors";
import type { GarmentPatch } from "./schemas";

const FULL = {
  colors: { orderBy: { rank: "asc" as const } },
  seasons: true,
  occasions: true,
  styles: true,
  images: { orderBy: { sortOrder: "asc" as const } },
  wearers: { include: { user: { select: { id: true, name: true } } } },
  owner: { select: { id: true, name: true } },
  analyses: { orderBy: { createdAt: "desc" as const }, take: 1 },
};

export type GarmentFull = NonNullable<Awaited<ReturnType<typeof getGarment>>>;

/** Crée une pièce « draft » à partir d'une photo : stockage, couleurs mesurées, job d'analyse. */
export async function createGarmentFromUpload(db: Db, actorId: string, buffer: Buffer, root?: string, opts: { analyze?: boolean } = {}) {
  const garment = await db.garment.create({
    data: {
      ownerId: actorId,
      status: "draft",
      fieldSources: {},
      wearers: { create: { userId: actorId } },
    },
  });
  try {
    const image = await storeImage(db, { buffer, ownerId: actorId, kind: "garment", garmentId: garment.id }, root);
    const colors = await extractColors(imageFilePath("ai", image.id, image.originalExt, root));
    await db.garment.update({
      where: { id: garment.id },
      data: {
        primaryImageId: image.id,
        fieldSources: { colors: "computed" },
        colors: {
          create: colors.map((c) => ({
            hex: c.hex, l: c.l, c: c.c, h: c.h, family: c.family, isNeutral: c.isNeutral, proportion: c.proportion, rank: c.rank,
          })),
        },
      },
    });
    if (opts.analyze === false) return { garmentId: garment.id, jobId: null };
    const job = await enqueue(db, { userId: actorId, type: "garment_analysis", payload: { garmentId: garment.id, imageId: image.id } });
    return { garmentId: garment.id, jobId: job.id };
  } catch (e) {
    await db.garment.delete({ where: { id: garment.id } }).catch(() => undefined);
    throw e;
  }
}

/** Lecture ouverte aux deux profils (le dressing de l'autre est consultable). */
export async function getGarment(db: Db, _actorId: string, id: string) {
  return db.garment.findUnique({ where: { id }, include: FULL });
}

async function requireOwned(db: Db, actorId: string, id: string) {
  const g = await db.garment.findUnique({ where: { id }, include: { wearers: true } });
  if (!g) throw new NotFoundError("Pièce introuvable.");
  if (g.ownerId !== actorId) throw new ForbiddenError("Seul le propriétaire peut modifier cette pièce.");
  return g;
}

const SCALAR_FIELDS = [
  "category", "subcategory", "pattern", "fit", "length", "formality", "warmth",
  "materialLabel", "brand", "size", "notes", "favorite",
] as const;

/** Mise à jour par le propriétaire. Tout champ modifié passe en source `user` et n'est plus écrasé par l'IA. */
export async function updateGarment(db: Db, actorId: string, id: string, patch: GarmentPatch) {
  const g = await requireOwned(db, actorId, id);
  const sources = { ...(g.fieldSources as FieldSources) };
  const data: Record<string, unknown> = {};

  for (const f of SCALAR_FIELDS) {
    if (patch[f] !== undefined) {
      data[f] = patch[f];
      if (f !== "favorite" && f !== "notes" && f !== "brand" && f !== "size" && f !== "materialLabel") sources[f] = "user";
    }
  }
  if (patch.category && patch.subcategory === undefined) {
    // Changer la catégorie sans sous-catégorie invalide l'ancienne sous-catégorie.
    data.subcategory = null;
    sources.subcategory = "user";
  }

  await db.$transaction(async (tx) => {
    const replace = async (field: "seasons" | "occasions" | "styles", values: string[]) => {
      const model = { seasons: tx.garmentSeason, occasions: tx.garmentOccasion, styles: tx.garmentStyle }[field] as unknown as {
        deleteMany: (a: object) => Promise<unknown>; createMany: (a: object) => Promise<unknown>;
      };
      await model.deleteMany({ where: { garmentId: id } });
      if (values.length) await model.createMany({ data: values.map((value) => ({ garmentId: id, value })) });
      sources[field] = "user";
    };
    if (patch.seasons) await replace("seasons", patch.seasons);
    if (patch.occasions) await replace("occasions", patch.occasions);
    if (patch.styles) await replace("styles", patch.styles);

    if (patch.colors) {
      await tx.garmentColor.deleteMany({ where: { garmentId: id } });
      await tx.garmentColor.createMany({
        data: patch.colors.map((c, rank) => {
          const lch = labToLch(rgbToOklab(hexToRgb(c.hex)));
          const family = classifyFamily(lch);
          return {
            garmentId: id, hex: c.hex.toUpperCase(), l: lch.l, c: lch.c, h: lch.h, family,
            name: c.name ?? null, isNeutral: isNeutralFamily(family), proportion: 1 / patch.colors!.length, rank,
          };
        }),
      });
      sources.colors = "user";
    }
    await tx.garment.update({ where: { id }, data: { ...data, fieldSources: sources } });
  });
  return getGarment(db, actorId, id);
}

/** « Tout est correct » : les valeurs estimées sont confirmées et la pièce est prête. */
export async function confirmGarment(db: Db, actorId: string, id: string) {
  const g = await requireOwned(db, actorId, id);
  const sources = Object.fromEntries(
    Object.entries(g.fieldSources as FieldSources).map(([k, v]) => [k, v === "ai" || v === "computed" ? "user" : v]),
  );
  await db.garment.update({ where: { id }, data: { status: "ready", fieldSources: sources } });
}

/** Propriétaire ou porteur autorisé. */
export async function setAvailability(db: Db, actorId: string, id: string, availability: Availability) {
  const g = await db.garment.findUnique({ where: { id }, include: { wearers: true } });
  if (!g) throw new NotFoundError("Pièce introuvable.");
  const allowed = g.ownerId === actorId || g.wearers.some((w) => w.userId === actorId);
  if (!allowed) throw new ForbiddenError();
  await db.garment.update({ where: { id }, data: { availability } });
}

/** Définit qui peut porter la pièce. Au moins un porteur doit rester. */
export async function setWearers(db: Db, actorId: string, id: string, userIds: string[]) {
  await requireOwned(db, actorId, id);
  const unique = [...new Set(userIds)];
  if (unique.length === 0) throw new ForbiddenError("Au moins une personne doit pouvoir porter la pièce.");
  const users = await db.user.count({ where: { id: { in: unique } } });
  if (users !== unique.length) throw new NotFoundError("Profil inconnu.");
  await db.$transaction([
    db.garmentWearer.deleteMany({ where: { garmentId: id } }),
    db.garmentWearer.createMany({ data: unique.map((userId) => ({ garmentId: id, userId })) }),
  ]);
}

export async function archiveGarment(db: Db, actorId: string, id: string) {
  await requireOwned(db, actorId, id);
  await db.garment.update({ where: { id }, data: { archivedAt: new Date(), availability: "archived" } });
}

/** Relance l'analyse IA sans écraser les champs confirmés. */
export async function reanalyzeGarment(db: Db, actorId: string, id: string) {
  const g = await requireOwned(db, actorId, id);
  if (!g.primaryImageId) throw new NotFoundError("Cette pièce n'a pas de photo.");
  await db.garment.update({ where: { id }, data: { status: "draft" } });
  return enqueue(db, { userId: actorId, type: "garment_analysis", payload: { garmentId: id, imageId: g.primaryImageId } });
}

export function isShared(g: { ownerId: string; wearers: { userId: string }[] }): boolean {
  return g.wearers.some((w) => w.userId !== g.ownerId);
}

/** Ajoute une photo à une pièce du propriétaire ; devient la photo principale si la pièce n'en avait pas. */
export async function addGarmentPhoto(db: Db, actorId: string, id: string, buffer: Buffer, root?: string) {
  const g = await requireOwned(db, actorId, id);
  const count = await db.image.count({ where: { garmentId: id } });
  const image = await storeImage(db, { buffer, ownerId: actorId, kind: "garment", garmentId: id, sortOrder: count }, root);
  if (!g.primaryImageId) await db.garment.update({ where: { id }, data: { primaryImageId: image.id } });
  return image;
}
