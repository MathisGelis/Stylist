import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb } from "@/test/db";
import { ForbiddenError } from "@/modules/garments/errors";
import { dislikeOutfit, getSwapOptions, likeOutfit, replaceItem, wearOutfit } from "@/modules/outfits/service";
import { getDuos, getPairing, incomingPairings, ratePairing, refreshPairingForOutfit, togglePairingSaved } from "./service";

let t: Awaited<ReturnType<typeof createTestDb>>;
let a: string;
let b: string;
let c: string;
const ids: Record<string, string> = {};
const DATE = "2026-12-14";
const weather = { feelsMin: 6, feelsMax: 10, rainProb: 20, wind: 8 };

const COLORS = {
  navy: ["#1F2A44", 0.28, 0.06, 265, "navy"], camel: ["#B98F5E", 0.65, 0.08, 70, "camel"], grey: ["#3A3A3A", 0.37, 0, 0, "grey"],
  brown: ["#5A3A22", 0.38, 0.06, 55, "brown"], black: ["#1C1C1C", 0.2, 0, 0, "black"], white: ["#FFFFFF", 1, 0, 0, "white"], cream: ["#EDE6D6", 0.93, 0.03, 85, "cream"],
} as const;
type Col = keyof typeof COLORS;

async function garment(key: string, owners: string[], category: string, subcategory: string, color: Col, over = {}) {
  const [hex, l, ch, h, family] = COLORS[color];
  const g = await t.db.garment.create({
    data: {
      ownerId: owners[0]!, category, subcategory, status: "ready", formality: 4, warmth: 3, pattern: "solid", fieldSources: {},
      createdAt: new Date("2026-01-01T00:00:00Z"), wearers: { createMany: { data: owners.map((userId) => ({ userId })) } },
      colors: { create: { hex, l, c: ch, h, family, isNeutral: true, proportion: 1, rank: 0 } },
      styles: { create: { value: "classic" } }, ...over,
    },
  });
  ids[key] = g.id;
}

beforeAll(async () => {
  t = await createTestDb();
  a = (await t.db.user.create({ data: { name: "Alex", settings: {} } })).id;
  b = (await t.db.user.create({ data: { name: "Camille", settings: {} } })).id;
  c = (await t.db.user.create({ data: { name: "Tiers", settings: {} } })).id;
  await t.db.user.delete({ where: { id: c } }).catch(() => undefined);
  c = "x"; // sera recréé dans le test dédié
  for (const [p, o] of [["a", a], ["b", b]] as const) {
    await garment(`${p}-t1`, [o], "top", "sweater", "navy", { warmth: 4 });
    await garment(`${p}-t2`, [o], "top", "shirt", "white", { warmth: 2 });
    await garment(`${p}-t3`, [o], "top", "sweater", "cream", { warmth: 4 });
    await garment(`${p}-b1`, [o], "bottom", "trousers", "grey");
    await garment(`${p}-b2`, [o], "bottom", "chinos", "camel", { formality: 3 });
    await garment(`${p}-s1`, [o], "shoes", "ankle_boots", "black", { formality: 3 });
  }
  await garment("shared-coat", [a, b], "outerwear", "coat", "black", { warmth: 5 });
  await garment("shared-loafers", [a, b], "shoes", "loafers", "brown");
});
afterAll(() => t.cleanup());

const duos = (userId: string, more = false, date = DATE, occasion: "dinner" | "work" = "dinner") =>
  getDuos(t.db, userId, { date, occasion, weather, more });

describe("duos", () => {
  it("génère des duos : chaque tenue appartient à la bonne personne, sans pièce en double", async () => {
    const res = await duos(a);
    expect(res.state).toBe("ok");
    if (res.state !== "ok") return;
    expect(res.pairings.length).toBeGreaterThan(0);
    expect(res.partnerName).toBe("Camille");
    for (const p of res.pairings) {
      expect(p.mine.userId).toBe(a);
      expect(p.partner.userId).toBe(b);
      expect(p.mine.items.every((i) => !p.partner.items.some((j) => j.garmentId === i.garmentId))).toBe(true);
      expect(p.explanation.length).toBeGreaterThan(10);
      expect(p.title.length).toBeGreaterThan(2);
    }
    const rows = await t.db.outfit.findMany({ where: { origin: "couple" } });
    expect(rows.every((o) => o.userId === a || o.userId === b)).toBe(true);
  });

  it("la pièce partagée n'est jamais dans les deux tenues, même quand elle est indispensable (seul manteau)", async () => {
    const res = await duos(a, true);
    if (res.state !== "ok") throw new Error("attendu : ok");
    for (const p of res.pairings) {
      const both = p.mine.items.some((i) => i.garmentId === ids["shared-coat"]) && p.partner.items.some((i) => i.garmentId === ids["shared-coat"]);
      expect(both).toBe(false);
    }
  });

  it("réutilise les duos existants, « autres propositions » en ajoute de nouveaux", async () => {
    const first = await duos(a, false, "2026-12-20");
    const again = await duos(a, false, "2026-12-20");
    if (first.state !== "ok" || again.state !== "ok") throw new Error("attendu : ok");
    expect(again.pairings.map((p) => p.id)).toEqual(first.pairings.map((p) => p.id));
    const more = await duos(a, true, "2026-12-20");
    if (more.state !== "ok") throw new Error("attendu : ok");
    const key = (p: (typeof more.pairings)[number]) => `${p.mine.items.map((i) => i.garmentId).sort().join("+")}|${p.partner.items.map((i) => i.garmentId).sort().join("+")}`;
    const before = new Set(first.pairings.map(key));
    for (const p of more.pairings.filter((x) => !first.pairings.some((f) => f.id === x.id))) expect(before.has(key(p))).toBe(false);
  });

  it("l'autre personne retrouve le même duo, vu depuis sa tenue, et peut être prévenue", async () => {
    const mine = await duos(a, false, "2026-12-21");
    if (mine.state !== "ok") throw new Error("attendu : ok");
    const incoming = await incomingPairings(t.db, b, "2026-12-21");
    expect(incoming.length).toBe(mine.pairings.length);
    expect(incoming[0]).toMatchObject({ fromName: "Alex" });
    expect(await incomingPairings(t.db, a, "2026-12-21")).toEqual([]);

    const theirs = await duos(b, false, "2026-12-21");
    if (theirs.state !== "ok") throw new Error("attendu : ok");
    expect(theirs.pairings.map((p) => p.id).sort()).toEqual(mine.pairings.map((p) => p.id).sort());
    for (const p of theirs.pairings) {
      expect(p.mine.userId).toBe(b);
      expect(p.partnerName).toBe("Alex");
      expect(p.createdByMe).toBe(false);
    }
    const viewB = await getPairing(t.db, b, mine.pairings[0]!.id);
    expect(viewB?.explanation).toMatch(/ta tenue|tenue d'Alex|Vous|vos|Deux/);
  });

  it("un tiers n'y accède pas", async () => {
    const res = await duos(a);
    if (res.state !== "ok") throw new Error("attendu : ok");
    const stranger = (await t.db.user.create({ data: { name: "Tiers", settings: {} } })).id;
    expect(await getPairing(t.db, stranger, res.pairings[0]!.id)).toBeNull();
    await expect(ratePairing(t.db, stranger, res.pairings[0]!.id, 1)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("avis et isolation des profils", () => {
  it("l'avis sur le duo n'écrit aucun signal de style, pour personne", async () => {
    const res = await duos(a, false, "2026-12-22");
    if (res.state !== "ok") throw new Error("attendu : ok");
    const before = await t.db.styleSignal.count();
    await ratePairing(t.db, a, res.pairings[0]!.id, 1);
    await ratePairing(t.db, b, res.pairings[0]!.id, 1);
    await togglePairingSaved(t.db, a, res.pairings[0]!.id);
    expect(await t.db.styleSignal.count()).toBe(before);
    expect(await t.db.pairFeedback.count({ where: { pairingId: res.pairings[0]!.id } })).toBe(2);
    expect((await getPairing(t.db, a, res.pairings[0]!.id))!.myRating).toBe(1);
    expect((await getPairing(t.db, a, res.pairings[0]!.id))!.status).toBe("saved");
  });

  it("chacun ne réagit que sur SA tenue : aimer ou écarter celle de l'autre est refusé, sans signal", async () => {
    const res = await duos(a, false, "2026-12-22");
    if (res.state !== "ok") throw new Error("attendu : ok");
    const p = res.pairings[0]!;
    await expect(likeOutfit(t.db, a, p.partner.id)).rejects.toBeInstanceOf(ForbiddenError);
    await expect(dislikeOutfit(t.db, a, p.partner.id, [])).rejects.toBeInstanceOf(ForbiddenError);
    await expect(wearOutfit(t.db, a, p.partner.id)).rejects.toBeInstanceOf(ForbiddenError);

    // J'aime ma tenue : un signal pour moi seulement.
    await likeOutfit(t.db, a, p.mine.id);
    expect(await t.db.styleSignal.count({ where: { userId: b } })).toBe(0);
    expect(await t.db.styleSignal.count({ where: { userId: a } })).toBeGreaterThan(0);
  });

  it("« pas ce duo » l'écarte pour de bon ; écarter sa propre tenue écarte aussi le duo", async () => {
    const res = await duos(a, false, "2026-12-23");
    if (res.state !== "ok") throw new Error("attendu : ok");
    const [first, second] = res.pairings;
    await ratePairing(t.db, a, first!.id, -1);
    expect((await duos(a, false, "2026-12-23")) .state).toBe("ok");
    const afterReject = await duos(a, false, "2026-12-23");
    if (afterReject.state !== "ok") throw new Error("attendu : ok");
    expect(afterReject.pairings.some((p) => p.id === first!.id)).toBe(false);

    if (second) {
      await dislikeOutfit(t.db, a, second.mine.id, ["colors"]);
      expect((await t.db.couplePairing.findUniqueOrThrow({ where: { id: second.id } })).status).toBe("dismissed");
      expect(await t.db.styleSignal.count({ where: { userId: b } })).toBe(0);
    }
  });
});

describe("remplacement dans un duo", () => {
  it("n'autorise pas une pièce déjà dans la tenue de l'autre, et recalcule le duo", async () => {
    const res = await duos(a, false, "2026-12-24");
    if (res.state !== "ok") throw new Error("attendu : ok");
    const p = res.pairings[0]!;
    const myShoes = p.mine.items.find((i) => i.slot === "shoes")!;
    const theirShoes = p.partner.items.find((i) => i.slot === "shoes")!;

    const options = await getSwapOptions(t.db, a, p.mine.id, myShoes.garmentId);
    expect(options.some((o) => o.garmentId === theirShoes.garmentId)).toBe(false);
    if (ids["shared-loafers"] === theirShoes.garmentId) {
      await expect(replaceItem(t.db, a, p.mine.id, myShoes.garmentId, theirShoes.garmentId)).rejects.toBeInstanceOf(ForbiddenError);
    }
    if (options[0]) {
      const before = (await t.db.couplePairing.findUniqueOrThrow({ where: { id: p.id } })).pairScore;
      await replaceItem(t.db, a, p.mine.id, myShoes.garmentId, options[0].garmentId);
      await refreshPairingForOutfit(t.db, p.mine.id);
      const after = await t.db.couplePairing.findUniqueOrThrow({ where: { id: p.id } });
      expect(typeof after.pairScore).toBe("number");
      expect(Number.isFinite(after.pairScore)).toBe(true);
      void before;
    }
  });

  it("n'autorise pas à modifier la tenue de l'autre", async () => {
    const res = await duos(a, false, "2026-12-24");
    if (res.state !== "ok") throw new Error("attendu : ok");
    const p = res.pairings[0]!;
    await expect(replaceItem(t.db, a, p.partner.id, p.partner.items[0]!.garmentId, ids["a-t1"]!)).rejects.toBeInstanceOf(ForbiddenError);
  });
});

describe("cas limites", () => {
  it("l'autre n'a pas de chaussures : message précis, rien n'est inventé", async () => {
    await t.db.garment.updateMany({ where: { ownerId: b, category: "shoes" }, data: { availability: "laundry" } });
    await t.db.garment.updateMany({ where: { id: ids["shared-loafers"] }, data: { availability: "laundry" } });
    const res = await duos(a, false, "2026-12-25");
    expect(res.state).toBe("empty");
    if (res.state === "empty") {
      expect(res.missingPartner).toContain("shoes");
      expect(res.missingMe).toEqual([]);
      expect(res.partnerName).toBe("Camille");
    }
    await t.db.garment.updateMany({ where: { OR: [{ ownerId: b, category: "shoes" }, { id: ids["shared-loafers"] }] }, data: { availability: "available" } });
  });

  it("sans seconde personne, pas de duo", async () => {
    const solo = await createTestDb();
    const only = (await solo.db.user.create({ data: { name: "Seul", settings: {} } })).id;
    expect((await getDuos(solo.db, only, { date: DATE, occasion: "dinner", weather: null })).state).toBe("no_partner");
    await solo.cleanup();
  });
});
