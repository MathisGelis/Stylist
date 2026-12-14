"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { deleteInspiration } from "./service";

export async function deleteInspirationAction(id: string) {
  const actor = await requireActor();
  await deleteInspiration(db(), actor.id, z.string().min(1).parse(id));
  revalidatePath("/discover/inspirations");
  redirect("/discover/inspirations");
}

export async function editTagAction(id: string, raw: unknown) {
  const actor = await requireActor();
  const op = z.object({ action: z.enum(["add", "remove"]), dimension: z.string().max(20), key: z.string().min(1).max(40) }).parse(raw);
  try {
    const { editInspirationTag } = await import("./service");
    await editInspirationTag(db(), actor.id, z.string().min(1).parse(id), op);
  } catch {
    return { ok: false as const };
  }
  revalidatePath(`/discover/inspirations/${id}`);
  revalidatePath("/discover/style");
  return { ok: true as const };
}
