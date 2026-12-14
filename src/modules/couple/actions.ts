"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { ForbiddenError, NotFoundError } from "@/modules/garments/errors";
import { OCCASIONS, type Occasion } from "@/modules/garments/constants";
import { resolveWeather } from "@/modules/outfits/weather";
import { getDuos, ratePairing, togglePairingSaved } from "./service";

type R<T = object> = ({ ok: true } & T) | { ok: false; error: string };

async function guarded<T extends object>(fn: () => Promise<T>): Promise<R<T>> {
  try {
    const out = await fn();
    revalidatePath("/couple", "layout");
    revalidatePath("/");
    return { ok: true, ...out };
  } catch (e) {
    if (e instanceof ForbiddenError || e instanceof NotFoundError) return { ok: false, error: e.message };
    if (e instanceof z.ZodError) return { ok: false, error: "Valeur invalide." };
    console.error("[couple]", e);
    return { ok: false, error: "Une erreur est survenue. Réessaie." };
  }
}

const id = z.string().min(1);

export async function moreDuosAction(input: unknown) {
  const actor = await requireActor();
  return guarded(async () => {
    const v = z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), occasion: z.enum(Object.keys(OCCASIONS) as [Occasion, ...Occasion[]]) }).parse(input);
    const res = await getDuos(db(), actor.id, { ...v, weather: await resolveWeather(db(), actor.id, v.date), more: true });
    return { added: res.state === "ok" ? res.added : 0 };
  });
}

export async function rateDuoAction(pairingId: string, rating: number) {
  const actor = await requireActor();
  return guarded(async () => { await ratePairing(db(), actor.id, id.parse(pairingId), z.union([z.literal(1), z.literal(-1), z.literal(0)]).parse(rating)); return {}; });
}

export async function saveDuoAction(pairingId: string) {
  const actor = await requireActor();
  return guarded(async () => { await togglePairingSaved(db(), actor.id, id.parse(pairingId)); return {}; });
}
