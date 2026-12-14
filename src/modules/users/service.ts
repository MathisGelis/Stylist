import "server-only";
import type { Db } from "@/lib/db";

export type Profile = { id: string; name: string; avatarImageId: string | null };

export async function listProfiles(db: Db): Promise<Profile[]> {
  return db.user.findMany({
    select: { id: true, name: true, avatarImageId: true },
    orderBy: { createdAt: "asc" },
  });
}

export async function createUser(db: Db, name: string) {
  const trimmed = name.trim();
  if (!trimmed) throw new Error("Le prénom est obligatoire.");
  return db.user.create({
    data: {
      name: trimmed,
      settings: { wornThresholdDays: 90, noRepeatYesterday: true },
      styleProfile: { create: { questionnaire: {}, derived: {}, pinned: {} } },
    },
  });
}

/** L'autre profil (le foyer compte exactement deux personnes). */
export async function getOtherUser(db: Db, actorId: string): Promise<Profile | null> {
  return db.user.findFirst({
    where: { id: { not: actorId } },
    select: { id: true, name: true, avatarImageId: true },
    orderBy: { createdAt: "asc" },
  });
}
