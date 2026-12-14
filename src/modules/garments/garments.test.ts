import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MockAiProvider } from "@/modules/ai/mock";
import { runNextJob } from "@/modules/jobs/service";
import { createTestDb } from "@/test/db";
import { applyGarmentAnalysis, runGarmentAnalysis } from "./analysis";
import { ForbiddenError } from "./errors";
import {
  confirmGarment, createGarmentFromUpload, getGarment, setAvailability, setWearers, updateGarment,
} from "./service";
import { garmentPatchSchema } from "./schemas";
import type { GarmentAnalysisResult } from "@/modules/ai/schemas";

let t: Awaited<ReturnType<typeof createTestDb>>;
let root: string;
let a: string;
let b: string;
let photo: Buffer;

const analysis = (over: Partial<GarmentAnalysisResult> = {}): GarmentAnalysisResult => ({
  multiple_items: false, category: "top", subcategory: "sweater", pattern: "solid", fit: "relaxed", length: null,
  styles: ["minimalist"], formality: 3, warmth: 4, seasons: ["winter"], occasions: ["everyday"],
  color_names: ["navy"], material_estimate: "wool?",
  confidence: { category: 0.9, subcategory: 0.8, pattern: 0.9, fit: 0.5, formality: 0.6, warmth: 0.6, seasons: 0.7, occasions: 0.7, styles: 0.6, material: 0.3 },
  ...over,
});
const meta = { model: "test", promptVersion: "t", durationMs: 1 };

beforeAll(async () => {
  t = await createTestDb();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "stylist-g-"));
  a = (await t.db.user.create({ data: { name: "A", settings: {} } })).id;
  b = (await t.db.user.create({ data: { name: "B", settings: {} } })).id;
  photo = await sharp({ create: { width: 400, height: 400, channels: 3, background: "#F4F4F4" } })
    .composite([{ input: { create: { width: 200, height: 260, channels: 3, background: "#1F2A44" } }, left: 100, top: 70 }])
    .jpeg().toBuffer();
});
afterAll(async () => {
  await t.cleanup();
  fs.rmSync(root, { recursive: true, force: true });
});

describe("création et analyse", () => {
  it("crée une pièce draft, mesure les couleurs et analyse via le job", async () => {
    const { garmentId, jobId } = await createGarmentFromUpload(t.db, a, photo, root);
    let g = await getGarment(t.db, a, garmentId);
    expect(g?.status).toBe("draft");
    expect(g?.colors[0]?.family).toBe("navy");
    expect(g?.wearers.map((w) => w.userId)).toEqual([a]);

    const ran = await runNextJob(t.db, {
      garment_analysis: (job) => runGarmentAnalysis(t.db, job.payload as never, { provider: new MockAiProvider(), root }),
    });
    expect(ran).toBe(true);
    expect((await t.db.aiJob.findUniqueOrThrow({ where: { id: jobId! } })).status).toBe("done");

    g = await getGarment(t.db, a, garmentId);
    expect(g?.status).toBe("to_review");
    expect(g?.category).toBeTruthy();
    expect((g?.fieldSources as Record<string, string>).category).toBe("ai");
    expect(g?.analyses).toHaveLength(1);
  });

  it("une valeur corrigée par l'utilisateur n'est jamais écrasée par une nouvelle analyse", async () => {
    const { garmentId } = await createGarmentFromUpload(t.db, a, photo, root);
    await applyGarmentAnalysis(t.db, garmentId, analysis(), meta);
    await updateGarment(t.db, a, garmentId, { category: "bottom", subcategory: "jeans", seasons: ["summer"] });

    await applyGarmentAnalysis(t.db, garmentId, analysis({ category: "dress", subcategory: "dress", seasons: ["winter"], formality: 5 }), meta);
    const g = await getGarment(t.db, a, garmentId);
    expect(g?.category).toBe("bottom");
    expect(g?.subcategory).toBe("jeans");
    expect(g?.seasons.map((s) => s.value)).toEqual(["summer"]);
    expect(g?.formality).toBe(5); // champ non corrigé : mis à jour par l'IA
  });

  it("la matière estimée est séparée de l'étiquette saisie", async () => {
    const { garmentId } = await createGarmentFromUpload(t.db, a, photo, root);
    await applyGarmentAnalysis(t.db, garmentId, analysis({ material_estimate: "cashmere?" }), meta);
    let g = await getGarment(t.db, a, garmentId);
    expect(g?.materialEstimate).toBe("cashmere?");
    expect(g?.materialLabel).toBeNull();
    await updateGarment(t.db, a, garmentId, { materialLabel: "100 % laine" });
    g = await getGarment(t.db, a, garmentId);
    expect(g?.materialLabel).toBe("100 % laine");
  });

  it("« tout est correct » confirme les valeurs estimées", async () => {
    const { garmentId } = await createGarmentFromUpload(t.db, a, photo, root);
    await applyGarmentAnalysis(t.db, garmentId, analysis(), meta);
    await confirmGarment(t.db, a, garmentId);
    const g = await getGarment(t.db, a, garmentId);
    expect(g?.status).toBe("ready");
    expect(Object.values(g!.fieldSources as Record<string, string>).every((v) => v === "user")).toBe(true);
  });
});

describe("droits", () => {
  it("l'autre ne peut pas modifier la pièce mais peut changer la disponibilité s'il est porteur", async () => {
    const { garmentId } = await createGarmentFromUpload(t.db, a, photo, root);
    await expect(updateGarment(t.db, b, garmentId, { favorite: true })).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setAvailability(t.db, b, garmentId, "laundry")).rejects.toBeInstanceOf(ForbiddenError);

    await setWearers(t.db, a, garmentId, [a, b]);
    await setAvailability(t.db, b, garmentId, "laundry");
    expect((await getGarment(t.db, a, garmentId))?.availability).toBe("laundry");
    await expect(setWearers(t.db, b, garmentId, [b])).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("au moins un porteur doit subsister", async () => {
    const { garmentId } = await createGarmentFromUpload(t.db, a, photo, root);
    await expect(setWearers(t.db, a, garmentId, [])).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("validation", () => {
  it("refuse une sous-catégorie incompatible", () => {
    expect(garmentPatchSchema.safeParse({ category: "top", subcategory: "jeans" }).success).toBe(false);
    expect(garmentPatchSchema.safeParse({ category: "bottom", subcategory: "jeans" }).success).toBe(true);
  });
});

describe("listGarments", () => {
  it("filtre par portée, couleur, catégorie et à vérifier", async () => {
    const { listGarments } = await import("./list");
    const own = await createGarmentFromUpload(t.db, a, photo, root);
    await applyGarmentAnalysis(t.db, own.garmentId, analysis({ category: "top", subcategory: "sweater" }), meta);
    const theirs = await createGarmentFromUpload(t.db, b, photo, root);
    await applyGarmentAnalysis(t.db, theirs.garmentId, analysis({ category: "bottom", subcategory: "jeans" }), meta);

    const ctx = { actorId: a, otherId: b, today: "2026-12-14", wornThresholdDays: 90 };
    const mine = await listGarments(t.db, { scope: "mine", category: "top", color: "navy", toReview: true }, ctx);
    expect(mine.map((g) => g.id)).toContain(own.garmentId);
    expect(mine.every((g) => g.ownerId === a)).toBe(true);

    const theirsList = await listGarments(t.db, { scope: "theirs" }, ctx);
    expect(theirsList.every((g) => g.ownerId === b)).toBe(true);

    // « Ce que je peux porter » n'inclut pas une pièce de l'autre non partagée.
    const wearable = await listGarments(t.db, { scope: "wearable" }, ctx);
    expect(wearable.map((g) => g.id)).not.toContain(theirs.garmentId);
    await setWearers(t.db, b, theirs.garmentId, [b, a]);
    expect((await listGarments(t.db, { scope: "wearable" }, ctx)).map((g) => g.id)).toContain(theirs.garmentId);
  });

  it("détecte les pièces peu portées", async () => {
    const { listGarments } = await import("./list");
    const g = await createGarmentFromUpload(t.db, a, photo, root);
    await applyGarmentAnalysis(t.db, g.garmentId, analysis(), meta);
    const ctx = { actorId: a, otherId: b, today: "2026-12-14", wornThresholdDays: 90 };
    // Trop récente (< 30 jours) : pas « peu portée ».
    expect((await listGarments(t.db, { scope: "mine", rarelyWorn: true }, ctx)).map((x) => x.id)).not.toContain(g.garmentId);
    await t.db.garment.update({ where: { id: g.garmentId }, data: { createdAt: new Date(Date.now() - 60 * 86_400_000) } });
    expect((await listGarments(t.db, { scope: "mine", rarelyWorn: true }, ctx)).map((x) => x.id)).toContain(g.garmentId);
    await t.db.garment.update({ where: { id: g.garmentId }, data: { lastWornOn: "2026-12-10" } });
    expect((await listGarments(t.db, { scope: "mine", rarelyWorn: true }, ctx)).map((x) => x.id)).not.toContain(g.garmentId);
  });
});
