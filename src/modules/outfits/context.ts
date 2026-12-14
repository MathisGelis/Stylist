import "server-only";
import type { Db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { addDays } from "@/lib/dates";
import { ForbiddenError } from "@/modules/garments/errors";
import { getStyleProfile } from "@/modules/profile/service";
import {
  EMPTY_PROFILE, EXCLUDED_CATEGORIES, nounFor, profileFromQuestionnaire, slotFor,
  type EngineGarment, type StylingContext, type Weather,
} from "@/modules/styling";
import type { Occasion } from "@/modules/garments/constants";

const GARMENT_INCLUDE = {
  colors: { orderBy: { rank: "asc" as const } },
  seasons: true,
  styles: true,
} satisfies Prisma.GarmentInclude;

type GarmentRow = Prisma.GarmentGetPayload<{ include: typeof GARMENT_INCLUDE }>;

export function toEngineGarment(g: GarmentRow): EngineGarment | null {
  const slot = slotFor(g.category, g.subcategory);
  if (!slot || !g.category || EXCLUDED_CATEGORIES.includes(g.category)) return null;
  return {
    id: g.id,
    category: g.category,
    subcategory: g.subcategory,
    slot,
    formality: g.formality ?? 3,
    warmth: g.warmth ?? 3,
    pattern: g.pattern,
    fit: g.fit,
    length: g.length,
    styles: g.styles.map((s) => s.value),
    seasons: g.seasons.map((s) => s.value),
    colors: g.colors.map((c) => ({ l: c.l, c: c.c, h: c.h, family: c.family, isNeutral: c.isNeutral, proportion: c.proportion, rank: c.rank })),
    lastWornOn: g.lastWornOn,
    createdOn: g.createdAt.toISOString().slice(0, 10),
    favorite: g.favorite,
    noun: nounFor(g.category, g.subcategory),
  };
}

/**
 * Pièces que `actorId` peut réellement porter à cette date : propriétaire ou porteur autorisé, disponibles,
 * prêtes à l'emploi, et non réservées par l'autre (pièce partagée déjà portée ce jour-là).
 */
export async function listWearable(db: Db, actorId: string, date: string) {
  return db.garment.findMany({
    where: {
      archivedAt: null,
      status: { in: ["to_review", "ready"] },
      availability: "available",
      category: { not: null },
      wearers: { some: { userId: actorId } },
      wearLogs: { none: { wornOn: date, userId: { not: actorId } } },
    },
    include: GARMENT_INCLUDE,
  });
}

export async function loadEngineGarments(db: Db, actorId: string, date: string): Promise<EngineGarment[]> {
  return (await listWearable(db, actorId, date)).map(toEngineGarment).filter((g): g is EngineGarment => g !== null);
}

export type ContextInput = { date: string; occasion: Occasion; weather: Weather | null };

/** Contexte complet du moteur pour une personne : pièces portables, profil, pièces à écarter. */
export async function buildContext(db: Db, actorId: string, input: ContextInput): Promise<StylingContext> {
  const [garments, style, user] = await Promise.all([
    loadEngineGarments(db, actorId, input.date),
    getStyleProfile(db, actorId),
    db.user.findUnique({ where: { id: actorId }, select: { settings: true } }),
  ]);
  if (!user) throw new ForbiddenError();
  const settings = (user.settings ?? {}) as { noRepeatYesterday?: boolean };
  let excludeGarmentIds: string[] | undefined;
  if (settings.noRepeatYesterday) {
    const yesterday = await db.wearLog.findMany({ where: { userId: actorId, wornOn: addDays(input.date, -1) }, select: { garmentId: true } });
    excludeGarmentIds = yesterday.map((w) => w.garmentId);
  }
  return {
    date: input.date,
    occasion: input.occasion,
    weather: input.weather,
    profile: Object.keys(style.answers).length > 0 ? profileFromQuestionnaire(style.answers) : EMPTY_PROFILE,
    garments,
    excludeGarmentIds,
  };
}
