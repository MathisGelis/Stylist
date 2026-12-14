import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/db";
import { ForbiddenError } from "@/modules/garments/errors";
import { saveAnswer } from "@/modules/profile/service";
import { listWearable } from "./context";
import {
  clearFeedback, createManualOutfit, dislikeOutfit, evaluateManual, getOutfit, getSuggestions, likeOutfit, listJournal,
  monthSummary, replaceItem, toggleSaved, undoWear, wearOutfit, getSwapOptions,
} from "./service";

let t: Awaited<ReturnType<typeof createTestDb>>;
let a: string;
let b: string;
const ids: Record<string, string> = {};

const COLORS: Record<string, { hex: string; l: number; c: number; h: number; family: string; neutral: boolean }> = {
  navy: { hex: "#1F2A44", l: 0.28, c: 0.06, h: 265, family: "navy", neutral: true },
  ecru: { hex: "#EDE6D6", l: 0.93, c: 0.03, h: 85, family: "cream", neutral: true },
  grey: { hex: "#3A3A3A", l: 0.37, c: 0.0, h: 0, family: "grey", neutral: true },
  brown: { hex: "#5A3A22", l: 0.38, c: 0.06, h: 55, family: "brown", neutral: true },
  camel: { hex: "#B98F5E", l: 0.65, c: 0.08, h: 70, family: "camel", neutral: true },
  white: { hex: "#FFFFFF", l: 1, c: 0, h: 0, family: "white", neutral: true },
  black: { hex: "#1C1C1C", l: 0.2, c: 0, h: 0, family: "black", neutral: true },
};

async function garment(key: string, owner: string, category: string, subcategory: string, color: string, over: Record<string, unknown> = {}) {
  const c = COLORS[color]!;
  const g = await t.db.garment.create({
    data: {
      ownerId: owner, category, subcategory, status: "ready", formality: 3, warmth: 3, pattern: "solid", fit: "regular",
      fieldSources: {}, createdAt: new Date("2026-01-01T00:00:00Z"),
      wearers: { create: { userId: owner } },
      colors: { create: { hex: c.hex, l: c.l, c: c.c, h: c.h, family: c.family, isNeutral: c.neutral, proportion: 1, rank: 0 } },
      styles: { create: { value: "minimalist" } },
      ...over,
    },
  });
  ids[key] = g.id;
  return g;
}

const DATE = "2026-12-14";
const weather = { feelsMin: 8, feelsMax: 12, rainProb: 20, wind: 10 };

beforeAll(async () => {
  t = await createTestDb();
  a = (await t.db.user.create({ data: { name: "A", settings: {} } })).id;
  b = (await t.db.user.create({ data: { name: "B", settings: {} } })).id;
  // Dressing d'A
  await garment("a-top1", a, "top", "sweater", "navy", { warmth: 4 });
  await garment("a-top2", a, "top", "shirt", "white", { formality: 4, warmth: 2 });
  await garment("a-top3", a, "top", "sweater", "ecru", { warmth: 4 });
  await garment("a-bot1", a, "bottom", "trousers", "grey", { formality: 4 });
  await garment("a-bot2", a, "bottom", "chinos", "camel");
  await garment("a-skirt", a, "bottom", "skirt", "camel");
  await garment("a-sh1", a, "shoes", "loafers", "brown", { formality: 4 });
  await garment("a-sh2", a, "shoes", "ankle_boots", "black");
  await garment("a-out1", a, "outerwear", "coat", "black", { warmth: 5, formality: 4 });
  // Pièces d'A indisponibles / non prêtes
  await garment("a-laundry", a, "top", "sweater", "navy", { availability: "laundry" });
  await garment("a-draft", a, "top", "sweater", "navy", { status: "draft" });
  await garment("a-archived", a, "top", "sweater", "navy", { archivedAt: new Date() });
  // Pièce de B non partagée, et pièce de B partagée avec A
  await garment("b-private", b, "shoes", "sneakers", "white");
  await garment("b-shared", b, "shoes", "derbies", "brown", { formality: 4 });
  await t.db.garmentWearer.create({ data: { garmentId: ids["b-shared"]!, userId: a } });
  // Dressing minimal de B
  await garment("b-top", b, "top", "shirt", "white", { formality: 3 });
  await garment("b-bot", b, "bottom", "trousers", "navy", { formality: 3 });
});
afterAll(() => t.cleanup());

const sug = (userId: string, more = false, date = DATE, occasion: "work" | "everyday" = "work") =>
  getSuggestions(t.db, userId, { date, occasion, weather, more });

describe("pièces portables", () => {
  it("exclut indisponibles, brouillons, archivées et pièces non partagées", async () => {
    const wearable = (await listWearable(t.db, a, DATE)).map((g) => g.id);
    for (const k of ["a-laundry", "a-draft", "a-archived", "b-private"]) expect(wearable).not.toContain(ids[k]);
    for (const k of ["a-top1", "a-sh1", "b-shared"]) expect(wearable).toContain(ids[k]);
  });
});

describe("suggestions", () => {
  it("génère trois tenues persistées, composées uniquement de pièces portables", async () => {
    const res = await sug(a);
    expect(res.outfits).toHaveLength(3);
    const wearable = new Set((await listWearable(t.db, a, DATE)).map((g) => g.id));
    for (const o of res.outfits) {
      expect(o.explanation.length).toBeGreaterThan(20);
      expect(o.title.length).toBeGreaterThan(3);
      for (const i of o.items) expect(wearable.has(i.garmentId)).toBe(true);
    }
  });

  it("réutilise les tenues existantes d'un appel à l'autre", async () => {
    const first = await sug(a);
    const second = await sug(a);
    expect(second.outfits.map((o) => o.id)).toEqual(first.outfits.map((o) => o.id));
  });

  it("« autres propositions » ajoute des tenues nouvelles, jamais déjà vues", async () => {
    const before = await sug(a);
    const more = await sug(a, true);
    const sigs = new Set(before.outfits.map((o) => o.items.map((i) => i.garmentId).sort().join("+")));
    const added = more.outfits.filter((o) => !before.outfits.some((x) => x.id === o.id));
    for (const o of added) expect(sigs.has(o.items.map((i) => i.garmentId).sort().join("+"))).toBe(false);
  });

  it("le dressing vide est signalé, un dressing sans chaussures aussi", async () => {
    const c = (await t.db.user.create({ data: { name: "C", settings: {} } })).id;
    expect((await sug(c)).empty).toBe(true);
    await garment("c-top", c, "top", "shirt", "white");
    await garment("c-bot", c, "bottom", "trousers", "navy");
    const res = await sug(c);
    expect(res.outfits).toHaveLength(0);
    expect(res.missing).toEqual(["shoes"]);
  });

  it("respecte les exclusions du questionnaire", async () => {
    await saveAnswer(t.db, a, "neverWear", ["skirt"]);
    const res = await sug(a, false, "2026-12-20");
    expect(res.outfits.length).toBeGreaterThan(0);
    for (const o of res.outfits) expect(o.items.some((i) => i.garmentId === ids["a-skirt"])).toBe(false);
  });
});

describe("retours", () => {
  it("j'aime / je n'aime pas : un rejet écarte la tenue et ne la repropose plus", async () => {
    const date = "2026-12-21";
    const res = await sug(a, false, date);
    const [first] = res.outfits;
    await likeOutfit(t.db, a, first!.id);
    expect((await getOutfit(t.db, a, first!.id))?.rating).toBe(1);

    const victim = res.outfits[1]!;
    await dislikeOutfit(t.db, a, victim.id, ["colors"]);
    const after = await sug(a, false, date);
    expect(after.outfits.some((o) => o.id === victim.id)).toBe(false);

    // Même tenue possible un autre jour ? Non : rejetée récemment, elle n'est plus proposée (30 jours).
    const sigVictim = victim.items.map((i) => i.garmentId).sort().join("+");
    const other = await sug(a, false, "2026-12-22");
    for (const o of other.outfits) expect(o.items.map((i) => i.garmentId).sort().join("+")).not.toBe(sigVictim);

    await clearFeedback(t.db, a, first!.id);
    expect((await getOutfit(t.db, a, first!.id))?.rating).toBeNull();
  });

  it("isolation : l'autre ne peut ni voir, ni noter, ni porter une tenue", async () => {
    const [o] = (await sug(a)).outfits;
    expect(await getOutfit(t.db, b, o!.id)).toBeNull();
    await expect(likeOutfit(t.db, b, o!.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(dislikeOutfit(t.db, b, o!.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(wearOutfit(t.db, b, o!.id)).rejects.toBeInstanceOf(ForbiddenError);
    expect(await t.db.outfitFeedback.count({ where: { userId: b } })).toBe(0);
  });

  it("enregistrer / désenregistrer", async () => {
    const [o] = (await sug(a)).outfits;
    await toggleSaved(t.db, a, o!.id);
    expect((await getOutfit(t.db, a, o!.id))?.status).toBe("saved");
    await toggleSaved(t.db, a, o!.id);
    expect((await getOutfit(t.db, a, o!.id))?.status).toBe("proposed");
  });
});

describe("port et réservation des pièces partagées", () => {
  const date = "2026-12-30";

  it("porter une tenue journalise les pièces, met à jour les compteurs et réserve la pièce partagée", async () => {
    // A porte une tenue contenant la pièce partagée de B (derbies) : on la force par remplacement.
    const res = await sug(a, false, date);
    const outfit = res.outfits[0]!;
    const shoes = outfit.items.find((i) => i.slot === "shoes")!;
    if (shoes.garmentId !== ids["b-shared"]) await replaceItem(t.db, a, outfit.id, shoes.garmentId, ids["b-shared"]!);
    await wearOutfit(t.db, a, outfit.id);

    const worn = await getOutfit(t.db, a, outfit.id);
    expect(worn?.status).toBe("worn");
    const logs = await t.db.wearLog.findMany({ where: { outfitId: outfit.id } });
    expect(logs).toHaveLength(worn!.items.length);
    const g = await t.db.garment.findUniqueOrThrow({ where: { id: ids["b-shared"]! } });
    expect(g.wearCount).toBe(1);
    expect(g.lastWornOn).toBe(date);

    // B ne peut plus compter sur cette pièce ce jour-là, mais la retrouve le lendemain.
    expect((await listWearable(t.db, b, date)).map((x) => x.id)).not.toContain(ids["b-shared"]);
    expect((await listWearable(t.db, b, "2026-12-31")).map((x) => x.id)).toContain(ids["b-shared"]);
  });

  it("annuler le port restaure compteurs et disponibilité", async () => {
    const outfit = (await sug(a, false, date)).outfits.find((o) => o.status === "worn")!;
    await undoWear(t.db, a, outfit.id);
    expect((await getOutfit(t.db, a, outfit.id))?.status).toBe("proposed");
    const g = await t.db.garment.findUniqueOrThrow({ where: { id: ids["b-shared"]! } });
    expect(g.wearCount).toBe(0);
    expect(g.lastWornOn).toBeNull();
    expect((await listWearable(t.db, b, date)).map((x) => x.id)).toContain(ids["b-shared"]);
  });

  it("porter une autre tenue le même jour remplace la précédente", async () => {
    const res = await sug(a, false, date);
    const [first, second] = res.outfits;
    await wearOutfit(t.db, a, first!.id);
    await wearOutfit(t.db, a, second!.id);
    expect((await getOutfit(t.db, a, first!.id))?.status).toBe("proposed");
    expect((await getOutfit(t.db, a, second!.id))?.status).toBe("worn");
    expect(await t.db.wearLog.count({ where: { userId: a, wornOn: date, outfitId: first!.id } })).toBe(0);
    await undoWear(t.db, a, second!.id);
  });

  it("refuse de porter une tenue dont une pièce n'est plus disponible", async () => {
    const o = (await sug(a, false, "2026-12-28")).outfits[0]!;
    const garmentId = o.items[0]!.garmentId;
    await t.db.garment.update({ where: { id: garmentId }, data: { availability: "laundry" } });
    await expect(wearOutfit(t.db, a, o.id)).rejects.toBeInstanceOf(ForbiddenError);
    await t.db.garment.update({ where: { id: garmentId }, data: { availability: "available" } });
  });
});

describe("remplacement", () => {
  it("propose des alternatives de même emplacement, applique le remplacement et recalcule l'explication", async () => {
    const outfit = (await sug(a, false, "2026-12-15")).outfits[0]!;
    const shoes = outfit.items.find((i) => i.slot === "shoes")!;
    const options = await getSwapOptions(t.db, a, outfit.id, shoes.garmentId);
    expect(options.length).toBeGreaterThan(0);
    expect(options.every((o) => o.garmentId !== shoes.garmentId)).toBe(true);

    await replaceItem(t.db, a, outfit.id, shoes.garmentId, options[0]!.garmentId);
    const after = await getOutfit(t.db, a, outfit.id);
    expect(after?.items.find((i) => i.slot === "shoes")?.garmentId).toBe(options[0]!.garmentId);
    expect(after?.items).toHaveLength(outfit.items.length);
    expect(after?.explanation.length).toBeGreaterThan(20);
  });

  it("refuse une pièce indisponible ou d'un autre emplacement", async () => {
    const outfit = (await sug(a, false, "2026-12-15")).outfits[0]!;
    const shoes = outfit.items.find((i) => i.slot === "shoes")!;
    await expect(replaceItem(t.db, a, outfit.id, shoes.garmentId, ids["b-private"]!)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(replaceItem(t.db, a, outfit.id, shoes.garmentId, ids["a-top1"]!)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(replaceItem(t.db, b, outfit.id, shoes.garmentId, ids["b-shared"]!)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("composition manuelle et journal", () => {
  it("évalue et enregistre une tenue composée à la main", async () => {
    const garmentIds = [ids["a-top1"]!, ids["a-bot1"]!, ids["a-sh1"]!];
    const ev = await evaluateManual(t.db, a, { date: DATE, occasion: "work", weather, garmentIds });
    expect(ev.issues).toEqual([]);
    expect(ev.explanation.length).toBeGreaterThan(20);
    const id = await createManualOutfit(t.db, a, { date: DATE, occasion: "work", weather, garmentIds });
    expect((await getOutfit(t.db, a, id))?.origin).toBe("manual");
  });

  it("signale les manques sans bloquer, et refuse les pièces d'autrui non partagées", async () => {
    const ev = await evaluateManual(t.db, a, { date: DATE, occasion: "work", weather, garmentIds: [ids["a-top1"]!, ids["a-bot1"]!] });
    expect(ev.issues).toContain("MISSING_SHOES");
    await expect(createManualOutfit(t.db, a, { date: DATE, occasion: "work", weather, garmentIds: [ids["a-top1"]!, ids["b-private"]!] })).rejects.toBeInstanceOf(ForbiddenError);
  });

  it("le journal liste les tenues portées, aimées et enregistrées de la personne seulement", async () => {
    const o = (await sug(a, false, "2026-12-16")).outfits[0]!;
    await wearOutfit(t.db, a, o.id);
    await likeOutfit(t.db, a, o.id);
    expect((await listJournal(t.db, a, "worn", DATE)).map((x) => x.id)).toContain(o.id);
    expect((await listJournal(t.db, a, "liked", DATE)).map((x) => x.id)).toContain(o.id);
    expect(await listJournal(t.db, b, "worn", DATE)).toEqual([]);
  });

  it("résume le mois à partir des ports", async () => {
    for (let d = 1; d <= 6; d++) {
      await t.db.wearLog.create({ data: { userId: a, garmentId: ids["a-top1"]!, wornOn: `2026-12-0${d}` } });
    }
    expect(await monthSummary(t.db, a, "2026-12")).toMatch(/^En décembre, tu as surtout porté (du|de l')/);
    expect(await monthSummary(t.db, b, "2026-12")).toBeNull();
  });
});
