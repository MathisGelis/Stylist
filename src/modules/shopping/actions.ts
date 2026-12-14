"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { ForbiddenError, NotFoundError } from "@/modules/garments/errors";
import {
  clearInsightsCache, createWishlistItem, deleteWishlistItem, dismissSuggestion, markBought, setWishStatus, updateWishlistSpec,
  WISH_STATUSES,
} from "./service";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function guarded<T extends object>(fn: () => Promise<T>): Promise<R<T>> {
  try {
    const out = await fn();
    revalidatePath("/shopping", "layout");
    return { ok: true, ...out };
  } catch (e) {
    if (e instanceof ForbiddenError || e instanceof NotFoundError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: e.issues[0]?.message ?? "Valeur invalide." };
    console.error("[shopping]", e);
    return { ok: false, error: "Une erreur est survenue. Réessaie." };
  }
}

export async function addToWishlistAction(spec: unknown) {
  const actor = await requireActor();
  return guarded(async () => ({ id: (await createWishlistItem(db(), actor.id, { ...(spec as object), origin: "gap_suggestion", status: "wanted" } as never)).id }));
}

export async function dismissSuggestionAction(key: string) {
  const actor = await requireActor();
  return guarded(async () => { await dismissSuggestion(db(), actor.id, key); clearInsightsCache(); return {}; });
}

/** Évaluation « à la description » : crée une envie (idée) puis ouvre sa fiche, où le score est calculé. */
export async function evaluateDescriptionAction(spec: unknown) {
  const actor = await requireActor();
  return guarded(async () => ({ id: (await createWishlistItem(db(), actor.id, { ...(spec as object), origin: "evaluation", status: "idea" } as never)).id }));
}

export async function setWishStatusAction(id: string, status: string) {
  const actor = await requireActor();
  return guarded(async () => { await setWishStatus(db(), actor.id, z.string().min(1).parse(id), z.enum(WISH_STATUSES).parse(status)); return {}; });
}

export async function updateWishSpecAction(id: string, spec: unknown) {
  const actor = await requireActor();
  return guarded(async () => { await updateWishlistSpec(db(), actor.id, z.string().min(1).parse(id), spec as never); return {}; });
}

export async function markBoughtAction(id: string) {
  const actor = await requireActor();
  return guarded(async () => {
    const garmentId = await markBought(db(), actor.id, z.string().min(1).parse(id));
    revalidatePath("/wardrobe");
    return { garmentId };
  });
}

export async function deleteWishAction(id: string) {
  const actor = await requireActor();
  return guarded(async () => { await deleteWishlistItem(db(), actor.id, z.string().min(1).parse(id)); return {}; });
}
