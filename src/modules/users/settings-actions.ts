"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { searchCities, type CityResult } from "@/modules/weather/service";

export async function searchCitiesAction(query: string): Promise<CityResult[]> {
  await requireActor();
  return searchCities(z.string().max(80).parse(query));
}

const location = z.object({
  label: z.string().trim().min(1).max(120),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().max(60).optional(),
});

export async function setLocationAction(input: unknown): Promise<{ ok: boolean }> {
  const actor = await requireActor();
  const v = location.safeParse(input);
  if (!v.success) return { ok: false };
  await db().user.update({
    where: { id: actor.id },
    data: { locationName: v.data.label, latitude: v.data.latitude, longitude: v.data.longitude, ...(v.data.timezone ? { timezone: v.data.timezone } : {}) },
  });
  revalidatePath("/");
  revalidatePath("/profile");
  return { ok: true };
}

export async function setPreferencesAction(input: unknown): Promise<{ ok: boolean }> {
  const actor = await requireActor();
  const v = z.object({ noRepeatYesterday: z.boolean() }).safeParse(input);
  if (!v.success) return { ok: false };
  const user = await db().user.findUniqueOrThrow({ where: { id: actor.id }, select: { settings: true } });
  await db().user.update({ where: { id: actor.id }, data: { settings: { ...((user.settings ?? {}) as object), ...v.data } } });
  revalidatePath("/");
  return { ok: true };
}
