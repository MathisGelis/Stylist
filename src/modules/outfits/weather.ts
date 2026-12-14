import "server-only";
import type { Db } from "@/lib/db";
import { getDayWeather } from "@/modules/weather/service";
import type { WeatherSnapshot } from "./service";

/** Météo de la personne pour une date (lieu enregistré dans son profil). Null = mode dégradé, sans météo. */
export async function resolveWeather(db: Db, userId: string, date: string): Promise<WeatherSnapshot | null> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { latitude: true, longitude: true } });
  const w = await getDayWeather(user?.latitude, user?.longitude, date);
  return w ? { feelsMin: w.feelsMin, feelsMax: w.feelsMax, rainProb: w.rainProb, wind: w.wind, summary: w.summary } : null;
}
