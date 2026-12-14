"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { ForbiddenError, NotFoundError } from "@/modules/garments/errors";
import { OCCASIONS, type Occasion } from "@/modules/garments/constants";
import {
  clearFeedback, createManualOutfit, dislikeOutfit, DISLIKE_REASONS, evaluateManual, getSwapOptions, likeOutfit,
  getSuggestions, replaceItem, toggleSaved, undoWear, wearOutfit, type ManualEvaluation, type SwapOption,
} from "./service";
import { refreshPairingForOutfit } from "@/modules/couple/service";
import { resolveWeather } from "./weather";

export type Result<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function guarded<T extends object>(fn: () => Promise<T>): Promise<Result<T>> {
  try {
    return { ok: true, ...(await fn()) };
  } catch (e) {
    if (e instanceof ForbiddenError || e instanceof NotFoundError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: "Valeur invalide." };
    console.error("[outfits] action", e);
    return { ok: false, error: "Une erreur est survenue. Réessaie." };
  }
}

const id = z.string().min(1);
const refresh = () => {
  revalidatePath("/");
  revalidatePath("/outfits/journal");
};

export async function likeAction(outfitId: string) {
  const actor = await requireActor();
  return guarded(async () => { await likeOutfit(db(), actor.id, id.parse(outfitId)); refresh(); return {}; });
}

export async function clearFeedbackAction(outfitId: string) {
  const actor = await requireActor();
  return guarded(async () => { await clearFeedback(db(), actor.id, id.parse(outfitId)); refresh(); return {}; });
}

export async function dislikeAction(outfitId: string, reasons: unknown) {
  const actor = await requireActor();
  return guarded(async () => {
    await dislikeOutfit(db(), actor.id, id.parse(outfitId), z.array(z.enum(DISLIKE_REASONS)).max(6).parse(reasons));
    refresh();
    return {};
  });
}

export async function toggleSavedAction(outfitId: string) {
  const actor = await requireActor();
  return guarded(async () => { await toggleSaved(db(), actor.id, id.parse(outfitId)); refresh(); return {}; });
}

export async function wearAction(outfitId: string) {
  const actor = await requireActor();
  return guarded(async () => { await wearOutfit(db(), actor.id, id.parse(outfitId)); refresh(); revalidatePath("/wardrobe"); return {}; });
}

export async function undoWearAction(outfitId: string) {
  const actor = await requireActor();
  return guarded(async () => { await undoWear(db(), actor.id, id.parse(outfitId)); refresh(); revalidatePath("/wardrobe"); return {}; });
}

export async function swapOptionsAction(outfitId: string, oldGarmentId: string): Promise<Result<{ options: SwapOption[] }>> {
  const actor = await requireActor();
  return guarded(async () => ({ options: await getSwapOptions(db(), actor.id, id.parse(outfitId), id.parse(oldGarmentId)) }));
}

export async function replaceItemAction(outfitId: string, oldGarmentId: string, newGarmentId: string) {
  const actor = await requireActor();
  return guarded(async () => {
    await replaceItem(db(), actor.id, id.parse(outfitId), id.parse(oldGarmentId), id.parse(newGarmentId));
    await refreshPairingForOutfit(db(), outfitId);
    refresh();
    revalidatePath("/couple", "layout");
    revalidatePath(`/outfits/${outfitId}`);
    return {};
  });
}

const manualInput = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  occasion: z.enum(Object.keys(OCCASIONS) as [Occasion, ...Occasion[]]),
  garmentIds: z.array(z.string().min(1)).max(12),
});

export async function evaluateManualAction(input: unknown): Promise<Result<{ evaluation: ManualEvaluation }>> {
  const actor = await requireActor();
  return guarded(async () => {
    const v = manualInput.parse(input);
    return { evaluation: await evaluateManual(db(), actor.id, { ...v, weather: await resolveWeather(db(), actor.id, v.date) }) };
  });
}

export async function createManualAction(input: unknown): Promise<Result<{ outfitId: string }>> {
  const actor = await requireActor();
  return guarded(async () => {
    const v = manualInput.parse(input);
    const outfitId = await createManualOutfit(db(), actor.id, { ...v, weather: await resolveWeather(db(), actor.id, v.date) });
    refresh();
    return { outfitId };
  });
}

export async function moreSuggestionsAction(input: unknown) {
  const actor = await requireActor();
  return guarded(async () => {
    const v = z.object({ date: manualInput.shape.date, occasion: manualInput.shape.occasion }).parse(input);
    const res = await getSuggestions(db(), actor.id, { ...v, weather: await resolveWeather(db(), actor.id, v.date), more: true });
    refresh();
    return { added: res.added };
  });
}
