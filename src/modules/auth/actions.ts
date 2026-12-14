"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { endSession, startSession } from "./service";

const schema = z.object({ userId: z.string().min(1) });

export async function selectProfileAction(formData: FormData) {
  const { userId } = schema.parse({ userId: formData.get("userId") });
  const user = await db().user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) redirect("/login");
  await startSession(user.id);
  redirect("/");
}

export async function switchProfileAction() {
  await endSession();
  redirect("/login");
}
