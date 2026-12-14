import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { MockAiProvider } from "@/modules/ai/mock";
import { ForbiddenError } from "@/modules/garments/errors";
import { runNextJob } from "@/modules/jobs/service";
import { saveAnswer } from "@/modules/profile/service";
import { createTestDb } from "@/test/db";
import {
  clearInsightsCache, createEvaluationFromPhoto, createWishlistItem, deleteWishlistItem, dismissSuggestion, evaluateWishlistItem,
  getInsights, getWishlistItem, listWishlist, markBought, runCandidateAnalysis, setWishStatus, updateWishlistSpec,
} from "./service";

let t: Awaited<ReturnType<typeof createTestDb>>;
let root: string;
let a: string;
let b: string;
const TODAY = "2026-12-14";

const COL = { white: ["#FFFFFF", 1, 0, 0, "white"], navy: ["#1F2A44", 0.28, 0.06, 265, "navy"], grey: ["#3A3A3A", 0.37, 0, 0, "grey"], camel: ["#B98F5E", 0.65, 0.08, 70, "camel"], black: ["#2B2B2B", 0.3, 0, 0, "black"], blue: ["#B9D4EE", 0.85, 0.04, 250, "blue"] } as const;
type ColorKey = keyof typeof COL;

async function garment(owner: string, category: string, subcategory: string, color: ColorKey, over = {}) {
  const [hex, l, c, h, family] = COL[color];
  return t.db.garment.create({
    data: {
      ownerId: owner, category, subcategory, status: "ready", formality: 4, warmth: 3, pattern: "solid", fieldSources: {},
      createdAt: new Date("2026-01-01T00:00:00Z"), wearers: { create: { userId: owner } },
      colors: { create: { hex, l, c, h, family, isNeutral: true, proportion: 1, rank: 0 } }, ...over,
    },
  });
}

beforeAll(async () => {
  t = await createTestDb();
  root = fs.mkdtempSync(path.join(os.tmpdir(), "stylist-s-"));
  process.env.DATA_DIR = root;
  process.env.SESSION_SECRET = "x".repeat(32);
  a = (await t.db.user.create({ data: { name: "A", settings: {} } })).id;
  b = (await t.db.user.create({ data: { name: "B", settings: {} } })).id;
  // Dressing d'A : de quoi composer des tenues de travail, mais une seule paire de chaussures décontractées.
  for (const [cat, sub, color, f] of [
    ["top", "shirt", "white", 4], ["top", "sweater", "navy", 3], ["top", "shirt", "blue", 4],
    ["bottom", "trousers", "grey", 4], ["bottom", "trousers", "navy", 4], ["bottom", "chinos", "camel", 3],
    ["outerwear", "coat", "black", 4], ["outerwear", "trench", "camel", 4], ["shoes", "sneakers", "white", 2],
    ["top", "tshirt", "grey", 2], ["top", "shirt", "camel", 3],
  ] as [string, string, ColorKey, number][]) await garment(a, cat, sub, color, { formality: f });
  await garment(b, "top", "shirt", "white");
  await saveAnswer(t.db, a, "occasions", ["work"]); // contextes d'analyse : le travail
});
afterAll(async () => { await t.cleanup(); fs.rmSync(root, { recursive: true, force: true }); });

describe("conseils d'achat", () => {
  it("pas assez de pièces : pas de conseil, message explicite côté interface", async () => {
    const out = await getInsights(t.db, b, TODAY);
    expect(out.enough).toBe(false);
    expect(out.suggestions).toEqual([]);
  });

  it("détecte le manque de chaussures et propose des pièces justifiées par des tenues réelles", async () => {
    clearInsightsCache();
    const out = await getInsights(t.db, a, TODAY);
    expect(out.enough).toBe(true);
    expect(out.gaps.length).toBeGreaterThan(0);
    expect(out.suggestions.length).toBeGreaterThan(0);
    for (const s of out.suggestions) {
      expect(s.versatility.score).toBeGreaterThan(0);
      expect(s.versatility.newOutfits).toBeGreaterThan(0);
      expect(s.examples.length).toBeGreaterThan(0);
      for (const ex of s.examples) expect(ex.items.some((i) => i.garmentId === null)).toBe(true); // la pièce évaluée figure dans chaque exemple
    }
    expect(out.suggestions.some((s) => s.spec.category === "shoes")).toBe(true);
  });

  it("« pas intéressé » écarte une suggestion, pour cette personne seulement", async () => {
    clearInsightsCache();
    const first = (await getInsights(t.db, a, TODAY)).suggestions[0]!;
    await dismissSuggestion(t.db, a, first.key);
    clearInsightsCache();
    expect((await getInsights(t.db, a, TODAY)).suggestions.map((s) => s.key)).not.toContain(first.key);
  });
});

describe("envies", () => {
  const spec = { category: "shoes", subcategory: "loafers", colorFamily: "navy", formality: 4 } as const;

  it("crée, évalue et enregistre le score ; l'autre ne voit rien", async () => {
    const item = await createWishlistItem(t.db, a, { ...spec, origin: "gap_suggestion" });
    expect(item.title).toBe("Mocassins · Marine");
    expect(item.status).toBe("idea");
    const ev = await evaluateWishlistItem(t.db, a, item.id, TODAY);
    expect(ev!.versatility.score).toBeGreaterThan(0);
    expect((await getWishlistItem(t.db, a, item.id))!.versatility).toMatchObject({ score: ev!.versatility.score });

    expect(await getWishlistItem(t.db, b, item.id)).toBeNull();
    expect(await listWishlist(t.db, b)).toEqual([]);
    await expect(evaluateWishlistItem(t.db, b, item.id, TODAY)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(setWishStatus(t.db, b, item.id, "wanted")).rejects.toBeInstanceOf(ForbiddenError);
    await expect(deleteWishlistItem(t.db, b, item.id)).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("valide la description", async () => {
    await expect(createWishlistItem(t.db, a, { ...spec, subcategory: "jeans" })).rejects.toThrow();
    await expect(createWishlistItem(t.db, a, { ...spec, formality: 9 })).rejects.toThrow();
  });

  it("statuts : idée → envie → abandon ; « acheté » passe uniquement par le bouton dédié", async () => {
    const item = await createWishlistItem(t.db, a, spec);
    await setWishStatus(t.db, a, item.id, "wanted");
    expect((await getWishlistItem(t.db, a, item.id))!.status).toBe("wanted");
    await expect(setWishStatus(t.db, a, item.id, "bought")).rejects.toBeInstanceOf(ForbiddenError);
    await setWishStatus(t.db, a, item.id, "dropped");
    expect((await getWishlistItem(t.db, a, item.id))!.status).toBe("dropped");
  });

  it("modifier la description invalide l'ancien score", async () => {
    const item = await createWishlistItem(t.db, a, spec);
    await evaluateWishlistItem(t.db, a, item.id, TODAY);
    await updateWishlistSpec(t.db, a, item.id, { ...spec, colorFamily: "brown" });
    const after = (await getWishlistItem(t.db, a, item.id))!;
    expect(after.title).toBe("Mocassins · Marron");
    expect(after.versatility).toBeNull();
  });

  it("« je l'ai achetée » crée la pièce à vérifier, une seule fois, et rattache le dressing de la bonne personne", async () => {
    const item = await createWishlistItem(t.db, a, { ...spec, origin: "manual" });
    const id1 = await markBought(t.db, a, item.id);
    const id2 = await markBought(t.db, a, item.id);
    expect(id2).toBe(id1);
    const g = await t.db.garment.findUniqueOrThrow({ where: { id: id1 }, include: { wearers: true, colors: true } });
    expect(g).toMatchObject({ ownerId: a, category: "shoes", subcategory: "loafers", status: "to_review", formality: 4 });
    expect(g.wearers.map((w) => w.userId)).toEqual([a]);
    expect((g.fieldSources as Record<string, string>).category).toBe("user"); // saisi par la personne, pas estimé
    expect(g.colors[0]!.family).toBe("navy");
    expect((await getWishlistItem(t.db, a, item.id))!.status).toBe("bought");
  });
});

describe("évaluer une pièce en photo", () => {
  it("analyse la photo (estimation), remplit la description, puis l'achat reprend la photo et marque les valeurs « estimées »", async () => {
    const photo = await sharp({ create: { width: 400, height: 500, channels: 3, background: "#F4F4F4" } })
      .composite([{ input: { create: { width: 200, height: 300, channels: 3, background: "#5A3A22" } }, left: 100, top: 100 }]).jpeg().toBuffer();
    const item = await createEvaluationFromPhoto(t.db, a, photo, root);
    expect(item.analysisStatus).toBe("pending");

    await runNextJob(t.db, { candidate_analysis: (job) => runCandidateAnalysis(t.db, job.payload as never, { provider: new MockAiProvider(), root }) });
    const done = (await getWishlistItem(t.db, a, item.id))!;
    expect(done.analysisStatus).toBe("done");
    expect(done.category).toBeTruthy();
    expect(done.colorFamily).toBe("brown");

    const garmentId = await markBought(t.db, a, item.id);
    const g = await t.db.garment.findUniqueOrThrow({ where: { id: garmentId } });
    expect(g.primaryImageId).toBe(item.imageId);
    expect((g.fieldSources as Record<string, string>).category).toBe("ai");
    const img = await t.db.image.findUniqueOrThrow({ where: { id: item.imageId! } });
    expect(img).toMatchObject({ garmentId, kind: "garment" });
  });

  it("l'échec définitif de l'analyse laisse l'envie éditable", async () => {
    const photo = await sharp({ create: { width: 100, height: 100, channels: 3, background: "#888" } }).jpeg().toBuffer();
    const item = await createEvaluationFromPhoto(t.db, a, photo, root);
    const failing = { analyzeGarment: async () => { throw new Error("panne"); }, analyzeInspiration: async () => { throw new Error("x"); }, health: async () => ({ ok: false, model: "x" }) };
    await expect(runCandidateAnalysis(t.db, { wishlistItemId: item.id }, { provider: failing as never, root, finalAttempt: true })).rejects.toThrow();
    expect((await getWishlistItem(t.db, a, item.id))!.analysisStatus).toBe("failed");
    await updateWishlistSpec(t.db, a, item.id, { category: "top", subcategory: "shirt", colorFamily: "white", formality: 3 });
    expect((await evaluateWishlistItem(t.db, a, item.id, TODAY))!.versatility.score).toBeGreaterThanOrEqual(0);
  });
});
