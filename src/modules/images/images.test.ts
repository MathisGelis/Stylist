import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/db";
import { canViewImage, ImageError, imageFilePath, storeImage } from "./service";
import { parsePublicImagePath } from "./paths";

let t: Awaited<ReturnType<typeof createTestDb>>;
let root: string;
let ownerId: string;

beforeAll(async () => {
  t = await createTestDb();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "stylist-img-"));
  ownerId = (await t.db.user.create({ data: { name: "A", settings: {} } })).id;
});
afterAll(async () => {
  await t.cleanup();
  fs.rmSync(root, { recursive: true, force: true });
});

describe("parsePublicImagePath", () => {
  const id = "123e4567-e89b-42d3-a456-426614174000";
  it("accepte un chemin valide", () => {
    expect(parsePublicImagePath(["thumb", `${id}.webp`])).toEqual({ variant: "thumb", id, ext: "webp" });
  });
  it.each([
    [["..", "etc", "passwd"]],
    [["thumb", `../${id}.webp`]],
    [["ai", `${id}.jpg`]], // la variante IA n'est jamais servie
    [["thumb", `${id}.svg`]],
    [["thumb", "not-a-uuid.webp"]],
    [["thumb", id, "extra"]],
    [["thumb", `${id}.webp%00.png`]],
  ])("refuse %j", (segments) => {
    expect(parsePublicImagePath(segments)).toBeNull();
  });
});

describe("storeImage", () => {
  it("conserve l'original, crée les dérivés et retire le GPS", async () => {
    const original = await sharp({ create: { width: 2400, height: 1800, channels: 3, background: "#884422" } })
      .withExif({ IFD0: { Copyright: "secret" }, IFD3: { GPSLatitudeRef: "N", GPSLatitude: "48/1 51/1 0/1" } })
      .jpeg()
      .toBuffer();
    const image = await storeImage(t.db, { buffer: original, ownerId, kind: "garment" }, root);

    expect(image.originalExt).toBe("jpg");
    expect(fs.readFileSync(imageFilePath("original", image.id, "jpg", root)).equals(original)).toBe(true);

    const display = await sharp(imageFilePath("display", image.id, "jpg", root)).metadata();
    expect(display.format).toBe("webp");
    expect(Math.max(display.width!, display.height!)).toBe(1600);
    expect(display.exif).toBeUndefined();

    const thumb = await sharp(imageFilePath("thumb", image.id, "jpg", root)).metadata();
    expect(Math.max(thumb.width!, thumb.height!)).toBe(480);
    expect(fs.existsSync(imageFilePath("ai", image.id, "jpg", root))).toBe(true);
  });

  it("refuse un fichier qui n'est pas une image", async () => {
    await expect(storeImage(t.db, { buffer: Buffer.from("hello"), ownerId, kind: "garment" }, root)).rejects.toBeInstanceOf(ImageError);
  });

  it("refuse un fichier trop lourd", async () => {
    await expect(
      storeImage(t.db, { buffer: Buffer.alloc(21 * 1024 * 1024), ownerId, kind: "garment" }, root),
    ).rejects.toThrow(/20 Mo/);
  });
});

describe("canViewImage", () => {
  it("les photos de pièces sont visibles par les deux, les inspirations par leur propriétaire seulement", () => {
    expect(canViewImage("b", { ownerId: "a", kind: "garment" })).toBe(true);
    expect(canViewImage("b", { ownerId: "a", kind: "inspiration" })).toBe(false);
    expect(canViewImage("a", { ownerId: "a", kind: "inspiration" })).toBe(true);
  });
});
