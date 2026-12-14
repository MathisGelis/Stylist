import "server-only";
import type { Db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { HIDDEN_CATEGORIES } from "./constants";

export type Scope = "mine" | "theirs" | "wearable";

export type GarmentFilters = {
  scope: Scope;
  q?: string;
  category?: string;
  color?: string;
  season?: string;
  occasion?: string;
  style?: string;
  availability?: string;
  favorite?: boolean;
  rarelyWorn?: boolean;
  toReview?: boolean;
};

export type ListContext = { actorId: string; otherId: string | null; today: string; wornThresholdDays: number };

function daysBefore(today: string, days: number): string {
  const d = new Date(`${today}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export function buildWhere(f: GarmentFilters, ctx: ListContext): Prisma.GarmentWhereInput {
  const and: Prisma.GarmentWhereInput[] = [{ archivedAt: null }, { category: { notIn: HIDDEN_CATEGORIES } }];

  if (f.scope === "mine") and.push({ ownerId: ctx.actorId });
  else if (f.scope === "theirs") and.push({ ownerId: ctx.otherId ?? "__none__" });
  else and.push({ wearers: { some: { userId: ctx.actorId } } });

  if (f.q) {
    const q = f.q.trim();
    and.push({
      OR: [
        { brand: { contains: q } }, { notes: { contains: q } }, { materialLabel: { contains: q } },
        { category: { contains: q } }, { subcategory: { contains: q } },
        { colors: { some: { OR: [{ name: { contains: q } }, { family: { contains: q } }] } } },
      ],
    });
  }
  if (f.category) and.push({ category: f.category });
  if (f.color) and.push({ colors: { some: { family: f.color } } });
  if (f.season) and.push({ seasons: { some: { value: f.season } } });
  if (f.occasion) and.push({ occasions: { some: { value: f.occasion } } });
  if (f.style) and.push({ styles: { some: { value: f.style } } });
  if (f.availability) and.push({ availability: f.availability });
  if (f.favorite) and.push({ favorite: true });
  if (f.toReview) and.push({ status: "to_review" });
  if (f.rarelyWorn) {
    and.push({
      availability: "available",
      createdAt: { lt: new Date(Date.now() - 30 * 86_400_000) },
      OR: [{ lastWornOn: null }, { lastWornOn: { lt: daysBefore(ctx.today, ctx.wornThresholdDays) } }],
    });
  }
  return { AND: and };
}

export async function listGarments(db: Db, f: GarmentFilters, ctx: ListContext) {
  return db.garment.findMany({
    where: buildWhere(f, ctx),
    include: { colors: { orderBy: { rank: "asc" }, take: 3 }, wearers: { select: { userId: true } } },
    orderBy: [{ category: "asc" }, { createdAt: "desc" }],
    take: 1000,
  });
}

export async function countToReview(db: Db, ownerId: string): Promise<number> {
  return db.garment.count({ where: { ownerId, status: "to_review", archivedAt: null } });
}

export async function countGarments(db: Db, ownerId: string): Promise<number> {
  return db.garment.count({ where: { ownerId, archivedAt: null, category: { notIn: HIDDEN_CATEGORIES } } });
}
