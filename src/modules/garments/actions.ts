"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { ForbiddenError, NotFoundError } from "./errors";
import { availabilitySchema, garmentPatchSchema } from "./schemas";
import {
  archiveGarment, confirmGarment, reanalyzeGarment, setAvailability, setWearers, updateGarment,
} from "./service";

export type ActionResult = { ok: true } | { ok: false; error: string };

async function guarded(fn: () => Promise<void>): Promise<ActionResult> {
  try {
    await fn();
    return { ok: true };
  } catch (e) {
    if (e instanceof ForbiddenError || e instanceof NotFoundError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: "Valeur invalide." };
    console.error("[garments] action", e);
    return { ok: false, error: "Une erreur est survenue. Réessaie." };
  }
}

const id = z.string().min(1);

export async function updateGarmentAction(garmentId: string, patch: unknown): Promise<ActionResult> {
  const actor = await requireActor();
  return guarded(async () => {
    await updateGarment(db(), actor.id, id.parse(garmentId), garmentPatchSchema.parse(patch));
    revalidatePath(`/wardrobe/${garmentId}`);
    revalidatePath("/wardrobe");
  });
}

export async function confirmGarmentAction(garmentId: string): Promise<ActionResult> {
  const actor = await requireActor();
  return guarded(async () => {
    await confirmGarment(db(), actor.id, id.parse(garmentId));
    revalidatePath(`/wardrobe/${garmentId}`);
    revalidatePath("/wardrobe");
  });
}

export async function setAvailabilityAction(garmentId: string, availability: unknown): Promise<ActionResult> {
  const actor = await requireActor();
  return guarded(async () => {
    await setAvailability(db(), actor.id, id.parse(garmentId), availabilitySchema.parse(availability));
    revalidatePath(`/wardrobe/${garmentId}`);
    revalidatePath("/wardrobe");
  });
}

export async function setWearersAction(garmentId: string, userIds: unknown): Promise<ActionResult> {
  const actor = await requireActor();
  return guarded(async () => {
    await setWearers(db(), actor.id, id.parse(garmentId), z.array(z.string()).parse(userIds));
    revalidatePath(`/wardrobe/${garmentId}`);
  });
}

export async function reanalyzeGarmentAction(garmentId: string): Promise<ActionResult> {
  const actor = await requireActor();
  return guarded(async () => {
    await reanalyzeGarment(db(), actor.id, id.parse(garmentId));
    revalidatePath(`/wardrobe/${garmentId}`);
  });
}

export async function archiveGarmentAction(garmentId: string) {
  const actor = await requireActor();
  const result = await guarded(async () => {
    await archiveGarment(db(), actor.id, id.parse(garmentId));
  });
  if (!result.ok) return result;
  revalidatePath("/wardrobe");
  redirect("/wardrobe");
}
