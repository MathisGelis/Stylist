import "server-only";
import { randomUUID } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import sharp, { type Metadata } from "sharp";
import type { Db } from "@/lib/db";
import { dataDir } from "@/lib/env";
import { fileExt, type OriginalExt, type Variant } from "./paths";

export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;

export type ImageKind = "garment" | "inspiration" | "avatar" | "colorimetry" | "candidate";
/** Photos privées à leur propriétaire ; les photos de pièces et avatars sont visibles par les deux profils. */
const SHARED_KINDS: ImageKind[] = ["garment", "avatar"];

export class ImageError extends Error {}

export function imageFilePath(variant: Variant, id: string, originalExt: string, root = dataDir()): string {
  return path.join(root, "images", variant, `${id}.${fileExt(variant, originalExt)}`);
}

function detectExt(format: string | undefined, heifCompression?: string): OriginalExt {
  if (format === "jpeg") return "jpg";
  if (format === "png") return "png";
  if (format === "webp") return "webp";
  if (format === "heif" && heifCompression === "hevc") {
    throw new ImageError(
      "Photo HEIC non prise en charge. Sur iPhone, choisis « Le plus compatible » dans Réglages > Appareil photo > Formats, ou importe la photo via une capture d'écran.",
    );
  }
  throw new ImageError("Format d'image non pris en charge (JPEG, PNG ou WebP attendus).");
}

export type StoreImageInput = {
  buffer: Buffer;
  ownerId: string;
  kind: ImageKind;
  garmentId?: string | null;
  sortOrder?: number;
};

/** Conserve l'original tel quel et génère display, thumb et ai (sans métadonnées EXIF/GPS). */
export async function storeImage(db: Db, input: StoreImageInput, root = dataDir()) {
  if (input.buffer.length === 0) throw new ImageError("Fichier vide.");
  if (input.buffer.length > MAX_UPLOAD_BYTES) throw new ImageError("Photo trop lourde (20 Mo maximum).");

  let meta: Metadata;
  try {
    meta = await sharp(input.buffer).metadata();
  } catch {
    throw new ImageError("Ce fichier n'est pas une image lisible.");
  }
  const ext = detectExt(meta.format, meta.compression);

  const id = randomUUID();
  const base = sharp(input.buffer).rotate(); // applique l'orientation EXIF ; les métadonnées ne sont pas recopiées
  const [display, thumb, ai] = await Promise.all([
    base.clone().resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true }),
    base.clone().resize({ width: 480, height: 480, fit: "inside", withoutEnlargement: true }).webp({ quality: 78 }).toBuffer(),
    base.clone().resize({ width: 1024, height: 1024, fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 88 }).toBuffer(),
  ]);

  const writes: [Variant, Buffer][] = [["original", input.buffer], ["display", display.data], ["thumb", thumb], ["ai", ai]];
  await Promise.all(
    writes.map(async ([variant, data]) => {
      const file = imageFilePath(variant, id, ext, root);
      await fs.mkdir(path.dirname(file), { recursive: true });
      await fs.writeFile(file, data);
    }),
  );

  return db.image.create({
    data: {
      id,
      ownerId: input.ownerId,
      kind: input.kind,
      garmentId: input.garmentId ?? null,
      originalExt: ext,
      width: display.info.width,
      height: display.info.height,
      bytes: input.buffer.length,
      sortOrder: input.sortOrder ?? 0,
    },
  });
}

export function canViewImage(actorId: string, image: { ownerId: string; kind: string }): boolean {
  return image.ownerId === actorId || SHARED_KINDS.includes(image.kind as ImageKind);
}

export async function deleteImageFiles(image: { id: string; originalExt: string }, root = dataDir()): Promise<void> {
  const variants: Variant[] = ["original", "display", "thumb", "ai"];
  await Promise.all(variants.map((v) => fs.rm(imageFilePath(v, image.id, image.originalExt, root), { force: true })));
}
