"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { ForbiddenError, NotFoundError } from "@/modules/garments/errors";
import {
  resetColorProfile, saveColorAnswers, savePhotoMeasurements, setManualSeason, setRecommendedOverride, toggleLikedFamily,
} from "./profile-service";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function guarded<T extends object>(fn: () => Promise<T>): Promise<R<T>> {
  try {
    const out = await fn();
    revalidatePath("/discover/colors");
    revalidatePath("/");
    return { ok: true, ...out };
  } catch (e) {
    if (e instanceof ForbiddenError || e instanceof NotFoundError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: "Valeur invalide." };
    console.error("[colors]", e);
    return { ok: false, error: "Une erreur est survenue. Réessaie." };
  }
}

export async function saveColorAnswerAction(id: string, value: string) {
  const actor = await requireActor();
  return guarded(async () => { await saveColorAnswers(db(), actor.id, { [id]: value }); return {}; });
}

const point = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) });
const points = z.object({ skin: point, hair: point, eye: point, white: point });

export async function measurePhotoAction(imageId: string, raw: unknown) {
  const actor = await requireActor();
  return guarded(async () => {
    const res = await savePhotoMeasurements(db(), actor.id, z.string().min(1).parse(imageId), points.parse(raw));
    return { warnings: res.flags };
  });
}

export async function setManualSeasonAction(raw: unknown) {
  const actor = await requireActor();
  return guarded(async () => {
    const v = z.union([
      z.object({ season: z.string() }),
      z.object({ undertone: z.enum(["warm", "cool", "neutral"]), value: z.enum(["light", "medium", "deep"]), chroma: z.enum(["soft", "bright"]) }),
    ]).parse(raw);
    await setManualSeason(db(), actor.id, v);
    return {};
  });
}

export async function resetColorProfileAction() {
  const actor = await requireActor();
  return guarded(async () => { await resetColorProfile(db(), actor.id); return {}; });
}

export async function toggleLikedAction(family: string, liked: boolean) {
  const actor = await requireActor();
  return guarded(async () => { await toggleLikedFamily(db(), actor.id, family, liked); return {}; });
}

export async function resetRecommendedAction() {
  const actor = await requireActor();
  return guarded(async () => { await setRecommendedOverride(db(), actor.id, null); return {}; });
}
