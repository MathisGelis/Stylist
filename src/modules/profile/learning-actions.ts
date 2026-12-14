"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { addSignals, getPinned, setPinned } from "./signals";
import { signalKey } from "./derive";

const input = z.object({ dimension: z.enum(["style", "color_family", "color_pair", "fit"]), key: z.string().min(1).max(60) });

/** « C'est juste » : renforce l'apprentissage par un signal manuel de la personne. */
export async function confirmLearnedAction(raw: unknown) {
  const actor = await requireActor();
  const { dimension, key } = input.parse(raw);
  await addSignals(db(), actor.id, [{ source: "manual", dimension, key, weight: 1.5 }]);
  revalidatePath("/discover/style");
}

/** « Pas vraiment » : l'apprentissage est écarté (réversible). */
export async function rejectLearnedAction(raw: unknown) {
  const actor = await requireActor();
  const { dimension, key } = input.parse(raw);
  const pinned = await getPinned(db(), actor.id);
  await setPinned(db(), actor.id, { ignored: [...new Set([...(pinned.ignored ?? []), signalKey(dimension, key)])] });
  revalidatePath("/discover/style");
  revalidatePath("/");
}

export async function restoreLearnedAction(id: string) {
  const actor = await requireActor();
  const pinned = await getPinned(db(), actor.id);
  await setPinned(db(), actor.id, { ignored: (pinned.ignored ?? []).filter((x) => x !== z.string().parse(id)) });
  revalidatePath("/discover/style");
}

/** Active ou désactive l'ajustement des suggestions selon l'usage (désactiver revient aux poids de base). */
export async function setUsageAdaptationAction(enabled: boolean) {
  const actor = await requireActor();
  await setPinned(db(), actor.id, { usageOff: !z.boolean().parse(enabled) });
  revalidatePath("/discover/style");
  revalidatePath("/");
}
