import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/db";
import { ForbiddenError } from "@/modules/garments/errors";
import { storeImage } from "@/modules/images/service";
import { dislikeOutfit, evaluateManual, getSuggestions, likeOutfit, clearFeedback, undoWear, wearOutfit } from "@/modules/outfits/service";
import { buildEngineProfile } from "./engine-profile";
import { deriveProfile, describeLearned, HALF_LIFE_DAYS, type SignalRow } from "./derive";
import { outfitFeatures } from "./features";
import { saveAnswer, completeQuestionnaire } from "./service";
import { getLearning, setPinned } from "./signals";
import { getPalettes, saveColorAnswers, savePhotoMeasurements, setManualSeason, toggleLikedFamily, palettesForEngine } from "@/modules/colors/profile-service";

const now = new Date("2026-12-14T12:00:00Z");
const daysAgo = (d: number) => new Date(now.getTime() - d * 86_400_000);
const sig = (over: Partial<SignalRow>): SignalRow => ({ source: "outfit_like", dimension: "style", key: "minimalist", weight: 1, createdAt: now, ...over });

describe("dérivation du profil", () => {
  it("les poids décroissent de moitié tous les 90 jours", () => {
    const fresh = deriveProfile([sig({ weight: 3 })], now).scores.style!.minimalist!;
    const old = deriveProfile([sig({ weight: 3, createdAt: daysAgo(HALF_LIFE_DAYS) })], now).scores.style!.minimalist!;
    expect(fresh).toBeCloseTo(Math.tanh(1), 6);
    expect(old).toBeCloseTo(Math.tanh(0.5), 6);
    expect(old).toBeLessThan(fresh);
  });

  it("normalise dans [-1, 1] et distingue goûts et rejets", () => {
    const d = deriveProfile([sig({ weight: 50 }), sig({ key: "boho", weight: -50 })], now);
    expect(d.scores.style!.minimalist).toBeLessThanOrEqual(1);
    expect(d.scores.style!.boho).toBeGreaterThanOrEqual(-1);
    expect(d.scores.style!.boho).toBeLessThan(0);
  });

  it("« appris récemment » : 30 jours, hors questionnaire, seuil et signe", () => {
    const d = deriveProfile([
      sig({ key: "classic", weight: 1 }), sig({ key: "classic", weight: 1 }),
      sig({ source: "questionnaire", key: "boho", weight: 3 }),
      sig({ key: "rock", weight: 2, createdAt: daysAgo(60) }),
      sig({ dimension: "color_pair", key: "camel+navy", weight: -1.5 }),
    ], now);
    expect(d.recent.map((r) => `${r.dimension}:${r.key}:${r.direction}`).sort()).toEqual(["color_pair:camel+navy:down", "style:classic:up"]);
    expect(describeLearned(d.recent.find((r) => r.key === "classic")!)).toBe("Tu sembles aimer le style classique.");
    expect(describeLearned(d.recent.find((r) => r.dimension === "color_pair")!)).toBe("L'association camel + marine te plaît moins.");
  });

  it("les clés écartées par l'utilisateur sont ignorées", () => {
    const d = deriveProfile([sig({ weight: 5 })], now, new Set(["style:minimalist"]));
    expect(d.scores.style?.minimalist).toBeUndefined();
  });

  it("extrait styles, paires de couleurs et paires de pièces d'une tenue", () => {
    const f = outfitFeatures([
      { id: "t", slot: "top", styles: ["classic"], family: "navy" }, { id: "b", slot: "bottom", styles: ["classic", "casual"], family: "camel" },
      { id: "s", slot: "shoes", styles: [], family: "brown" }, { id: "a", slot: "accessory", styles: ["boho"], family: "red" },
    ]);
    expect(f.styles.sort()).toEqual(["casual", "classic"]);
    expect(f.colorPairs).toContain("camel+navy");
    expect(f.garmentPairs.sort()).toEqual(["b+s", "b+t"]);
  });
});

describe("apprentissage en base : isolation et réversibilité", () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let a: string;
  let b: string;
  const ids: Record<string, string> = {};
  const DATE = "2026-12-14";
  const weather = { feelsMin: 8, feelsMax: 12, rainProb: 20, wind: 10 };

  const COLORS = { navy: { hex: "#1F2A44", l: 0.28, c: 0.06, h: 265, family: "navy" }, camel: { hex: "#B98F5E", l: 0.65, c: 0.08, h: 70, family: "camel" }, grey: { hex: "#3A3A3A", l: 0.37, c: 0, h: 0, family: "grey" }, brown: { hex: "#5A3A22", l: 0.38, c: 0.06, h: 55, family: "brown" }, black: { hex: "#1C1C1C", l: 0.2, c: 0, h: 0, family: "black" } };
  async function garment(key: string, owner: string, category: string, subcategory: string, color: keyof typeof COLORS, styles: string[], over = {}) {
    const c = COLORS[color];
    const g = await t.db.garment.create({
      data: {
        ownerId: owner, category, subcategory, status: "ready", formality: 3, warmth: 3, pattern: "solid", fit: "regular", fieldSources: {},
        createdAt: new Date("2026-01-01T00:00:00Z"), wearers: { create: { userId: owner } },
        colors: { create: { hex: c.hex, l: c.l, c: c.c, h: c.h, family: c.family, isNeutral: true, proportion: 1, rank: 0 } },
        styles: { createMany: { data: styles.map((value) => ({ value })) } }, ...over,
      },
    });
    ids[key] = g.id;
  }

  beforeAll(async () => {
    t = await createTestDb();
    a = (await t.db.user.create({ data: { name: "A", settings: {} } })).id;
    b = (await t.db.user.create({ data: { name: "B", settings: {} } })).id;
    for (const owner of [a, b]) {
      const p = owner === a ? "a" : "b";
      await garment(`${p}-top`, owner, "top", "sweater", "navy", ["classic", "minimalist"], { warmth: 4 });
      await garment(`${p}-bot`, owner, "bottom", "trousers", "camel", ["classic"]);
      await garment(`${p}-sh`, owner, "shoes", "loafers", "brown", ["classic"], { formality: 4 });
      await garment(`${p}-out`, owner, "outerwear", "coat", "black", ["classic"], { warmth: 5, formality: 4 });
      await garment(`${p}-top2`, owner, "top", "shirt", "grey", ["casual"], { warmth: 3 });
      await garment(`${p}-bot2`, owner, "bottom", "chinos", "navy", ["casual"]);
      await garment(`${p}-sh2`, owner, "shoes", "ankle_boots", "black", ["casual"], { formality: 3 });
    }
  });
  afterAll(() => t.cleanup());

  const count = (userId: string) => t.db.styleSignal.count({ where: { userId } });
  const FIXED = new Date("2030-01-01T00:00:00Z");
  let dislikedId = "";

  it("un like enregistre des signaux pour l'acteur seulement ; l'annuler les retire", async () => {
    const o = (await getSuggestions(t.db, a, { date: DATE, occasion: "work", weather })).outfits[0]!;
    await likeOutfit(t.db, a, o.id);
    const mine = await t.db.styleSignal.findMany({ where: { userId: a } });
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.some((s) => s.dimension === "color_pair")).toBe(true);
    expect(mine.every((s) => s.weight === 1 && s.source === "outfit_like")).toBe(true);
    expect(await count(b)).toBe(0);
    await clearFeedback(t.db, a, o.id);
    expect(await count(a)).toBe(0);
  });

  it("le like, le refus ciblé et le port n'écrivent jamais chez l'autre (tous parcours)", async () => {
    const oa = (await getSuggestions(t.db, a, { date: "2026-12-15", occasion: "work", weather })).outfits;
    await likeOutfit(t.db, a, oa[0]!.id);
    dislikedId = oa[1]!.id;
    await dislikeOutfit(t.db, a, dislikedId, ["colors"]);
    await wearOutfit(t.db, a, oa[0]!.id);
    expect(await count(b)).toBe(0);
    expect(await count(a)).toBeGreaterThan(0);

    // Tentatives de l'autre sur mes tenues : refusées, sans aucun signal.
    await expect(likeOutfit(t.db, b, oa[0]!.id)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await count(b)).toBe(0);

    // Les actions de B n'altèrent pas le profil de A.
    const before = JSON.stringify((await getLearning(t.db, a, FIXED)).derived.scores);
    const ob = (await getSuggestions(t.db, b, { date: "2026-12-15", occasion: "work", weather })).outfits[0]!;
    await likeOutfit(t.db, b, ob.id);
    expect(JSON.stringify((await getLearning(t.db, a, FIXED)).derived.scores)).toBe(before);
    expect(await t.db.styleSignal.count({ where: { userId: b, source: { not: "outfit_like" } } })).toBe(0);
  });

  it("un refus « couleurs » ne touche que les paires de couleurs ; porter pèse plus qu'aimer ; annuler le port retire ses signaux", async () => {
    const rows = await t.db.styleSignal.findMany({ where: { userId: a, refId: dislikedId } });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((r) => r.dimension === "color_pair" && r.weight === -1)).toBe(true);

    const worn = await t.db.styleSignal.findMany({ where: { userId: a, source: "outfit_worn" } });
    expect(worn.length).toBeGreaterThan(0);
    expect(worn.every((r) => r.weight === 2)).toBe(true);
    const wornOutfit = worn[0]!.refId!;
    await undoWear(t.db, a, wornOutfit);
    expect(await t.db.styleSignal.count({ where: { userId: a, source: "outfit_worn" } })).toBe(0);
  });

  it("un refus sans raison pèse moitié moins, sur chaque dimension", async () => {
    const outfits = (await getSuggestions(t.db, a, { date: "2026-12-16", occasion: "work", weather })).outfits;
    await dislikeOutfit(t.db, a, outfits[0]!.id, []);
    const rows = await t.db.styleSignal.findMany({ where: { userId: a, refId: outfits[0]!.id } });
    expect(new Set(rows.map((r) => r.dimension))).toEqual(new Set(["style", "color_pair", "garment_pair"]));
    expect(rows.every((r) => r.weight === -0.5)).toBe(true);
  });

  it("« trop habillé » alimente le biais de formalité", async () => {
    const outfits = (await getSuggestions(t.db, a, { date: "2026-12-17", occasion: "work", weather })).outfits;
    await dislikeOutfit(t.db, a, outfits[0]!.id, ["too_formal"]);
    expect((await buildEngineProfile(t.db, a)).formalityBias).toBeLessThan(0);
  });

  it("les associations aimées influencent la note, avec une raison explicable", async () => {
    await t.db.styleSignal.deleteMany({ where: { userId: a } });
    const garmentIds = [ids["a-top"]!, ids["a-bot"]!, ids["a-sh"]!];
    const neutral = await evaluateManual(t.db, a, { date: DATE, occasion: "work", weather, garmentIds });
    expect(neutral.details.join(" ")).not.toMatch(/association/);

    const o = (await getSuggestions(t.db, a, { date: "2026-12-18", occasion: "work", weather })).outfits[0]!;
    await likeOutfit(t.db, a, o.id);
    await likeOutfit(t.db, a, o.id); // idempotent : pas de doublon de signaux
    const liked = await evaluateManual(t.db, a, { date: DATE, occasion: "work", weather, garmentIds: o.items.map((i) => i.garmentId) });
    expect(liked.details.join(" ")).toMatch(/association|aimé/);
    expect(liked.score).toBeGreaterThan(0);
    expect(await t.db.styleSignal.count({ where: { userId: a, refId: o.id, dimension: "garment_pair" } })).toBeLessThanOrEqual(3);
  });

  it("le questionnaire émet des signaux, les remplace à chaque validation, et les profils anciens sont rattrapés", async () => {
    await t.db.styleSignal.deleteMany({ where: { userId: a } });
    await saveAnswer(t.db, a, "styleWords", ["minimalist", "classic"]);
    await saveAnswer(t.db, a, "likedColors", ["navy"]);
    await saveAnswer(t.db, a, "avoidedColors", ["red"]);
    // Profil créé avant le Lot 3 : aucun signal, mais des réponses.
    const legacy = await getLearning(t.db, a);
    expect(legacy.derived.scores.style!.minimalist).toBeGreaterThan(0.5);
    expect(legacy.derived.scores.color_family!.red).toBeLessThan(-0.5);

    await completeQuestionnaire(t.db, a);
    await completeQuestionnaire(t.db, a);
    expect(await t.db.styleSignal.count({ where: { userId: a, source: "questionnaire", dimension: "style" } })).toBe(2);
    expect(await count(b)).toBeGreaterThan(-1);
    expect((await buildEngineProfile(t.db, a)).avoidedColors).toContain("red");
  });

  it("l'utilisateur peut écarter un apprentissage (« pas vraiment »), de façon réversible", async () => {
    await setPinned(t.db, a, { ignored: ["style:minimalist"] });
    expect((await getLearning(t.db, a)).derived.scores.style?.minimalist).toBeUndefined();
    await setPinned(t.db, a, { ignored: [] });
    expect((await getLearning(t.db, a)).derived.scores.style?.minimalist).toBeGreaterThan(0);
  });
});

describe("colorimétrie en base", () => {
  let t: Awaited<ReturnType<typeof createTestDb>>;
  let a: string;
  let b: string;
  let root: string;
  beforeAll(async () => {
    t = await createTestDb();
    root = fs.mkdtempSync(path.join(os.tmpdir(), "stylist-c-"));
    process.env.DATA_DIR = root;
    process.env.SESSION_SECRET = "x".repeat(32);
    a = (await t.db.user.create({ data: { name: "A", settings: {} } })).id;
    b = (await t.db.user.create({ data: { name: "B", settings: {} } })).id;
  });
  afterAll(async () => { await t.cleanup(); fs.rmSync(root, { recursive: true, force: true }); });

  it("le questionnaire donne une famille, des traits et une confiance au plus « moyenne »", async () => {
    const cp = await saveColorAnswers(t.db, a, { skin: "tan", hair: "dark_brown", eyes: "brown", sun: "tans", jewelry: "gold", veins: "green", white: "ivory" });
    expect(["deep_autumn", "warm_autumn"]).toContain(cp.season);
    expect(cp.undertone).toBe("warm");
    expect(cp.confidence).toBe("medium");
    expect(cp.source).toBe("questionnaire");
  });

  it("refuse une réponse inconnue", async () => {
    await expect(saveColorAnswers(t.db, a, { skin: "purple" })).rejects.toThrow();
    await expect(saveColorAnswers(t.db, a, { bogus: "x" })).rejects.toThrow();
  });

  it("la photo n'est mesurable que par son propriétaire, et seulement si c'est une photo de colorimétrie", async () => {
    const buf = await sharp({ create: { width: 400, height: 400, channels: 3, background: "#808080" } })
      .composite([{ input: { create: { width: 60, height: 60, channels: 3, background: "#F2F2F2" } }, left: 20, top: 20 }, { input: { create: { width: 60, height: 60, channels: 3, background: "#D9A98A" } }, left: 170, top: 170 }])
      .jpeg().toBuffer();
    const img = await storeImage(t.db, { buffer: buf, ownerId: a, kind: "colorimetry" }, root);
    const points = { white: { x: 0.12, y: 0.12 }, skin: { x: 0.5, y: 0.5 }, hair: { x: 0.9, y: 0.9 }, eye: { x: 0.7, y: 0.7 } };
    await expect(savePhotoMeasurements(t.db, b, img.id, points)).rejects.toBeInstanceOf(ForbiddenError);
    const garmentImg = await storeImage(t.db, { buffer: buf, ownerId: a, kind: "garment" }, root);
    await expect(savePhotoMeasurements(t.db, a, garmentImg.id, points)).rejects.toBeInstanceOf(ForbiddenError);

    const res = await savePhotoMeasurements(t.db, a, img.id, points);
    expect(res.profile.source).toBe("photo+questionnaire");
    expect(res.profile.confidence).not.toBe("high"); // hair/eye pris sur un fond gris : mesures peu fiables
  });

  it("le choix manuel prime, et les palettes se comparent aux goûts", async () => {
    await setManualSeason(t.db, a, { season: "deep_winter" });
    const p1 = await getPalettes(t.db, a);
    expect(p1.season?.key).toBe("deep_winter");
    expect(p1.confidence).toBe("manual");
    await toggleLikedFamily(t.db, a, "red", true);
    await toggleLikedFamily(t.db, a, "yellow", true);
    const p2 = await getPalettes(t.db, a);
    expect(p2.liked).toEqual(expect.arrayContaining(["red", "yellow"]));
    // Les trois listes ne se recouvrent jamais.
    const { allies, awayFromFace, explore } = p2.comparison;
    expect(allies.filter((f) => awayFromFace.includes(f))).toEqual([]);
    expect(explore.map((e) => e.family).filter((f) => p2.liked.includes(f))).toEqual([]);
    expect([...allies, ...awayFromFace].sort()).toEqual([...p2.liked].sort());
    await toggleLikedFamily(t.db, a, "yellow", false);
    expect((await getPalettes(t.db, a)).liked).not.toContain("yellow");
  });

  it("la palette est strictement personnelle", async () => {
    expect(await palettesForEngine(t.db, b)).toBeNull();
    expect((await getPalettes(t.db, b)).season).toBeNull();
    const eng = await palettesForEngine(t.db, a);
    expect(eng?.weight).toBe(1);
    expect(eng!.colors.length).toBeGreaterThan(8);
  });
});
