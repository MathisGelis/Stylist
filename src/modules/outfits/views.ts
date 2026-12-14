import "server-only";
import type { Db } from "@/lib/db";
import type { Prisma } from "@/generated/prisma/client";
import { colorFamilyName, garmentTitle } from "@/modules/garments/labels";

export const OUTFIT_INCLUDE = {
  items: {
    orderBy: { position: "asc" as const },
    include: { garment: { include: { colors: { orderBy: { rank: "asc" as const }, take: 2 } } } },
  },
  feedback: true,
} satisfies Prisma.OutfitInclude;

type OutfitRow = Prisma.OutfitGetPayload<{ include: typeof OUTFIT_INCLUDE }>;

export type OutfitView = {
  id: string;
  userId: string;
  forDate: string;
  occasion: string;
  origin: string;
  title: string;
  explanation: string;
  details: string[];
  issues: string[];
  stretched: boolean;
  status: string;
  score: number;
  weather: { feelsMin: number; feelsMax: number; rainProb: number; summary?: string } | null;
  rating: number | null;
  items: {
    garmentId: string;
    slot: string;
    title: string;
    imageId: string | null;
    colorLabel: string | null;
    availability: string;
  }[];
};

export function toView(o: OutfitRow, actorId: string): OutfitView {
  const bd = (o.scoreBreakdown ?? {}) as { details?: string[]; issues?: string[]; stretched?: boolean };
  return {
    id: o.id,
    userId: o.userId,
    forDate: o.forDate,
    occasion: o.occasion,
    origin: o.origin,
    title: o.title ?? "Tenue du jour",
    explanation: o.explanation,
    details: bd.details ?? [],
    issues: bd.issues ?? [],
    stretched: bd.stretched ?? false,
    status: o.status,
    score: o.score,
    weather: (o.weather as OutfitView["weather"]) ?? null,
    rating: o.feedback.find((f) => f.userId === actorId)?.rating ?? null,
    items: o.items.map((i) => ({
      garmentId: i.garmentId,
      slot: i.slot,
      title: garmentTitle(i.garment),
      imageId: i.garment.primaryImageId,
      colorLabel: colorFamilyName(i.garment.colors[0]?.family),
      availability: i.garment.availability,
    })),
  };
}

export async function getOutfitRow(db: Db, id: string) {
  return db.outfit.findUnique({ where: { id }, include: OUTFIT_INCLUDE });
}
