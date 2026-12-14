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
