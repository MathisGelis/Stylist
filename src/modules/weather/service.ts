import "server-only";
import { summarizeDay, type DayWeather, type Hourly } from "./parse";

const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search";
const CACHE_MS = 30 * 60 * 1000;
const TIMEOUT_MS = 8000;

type CacheEntry = { at: number; hourly: Hourly };
const cache = new Map<string, CacheEntry>();

const round = (x: number) => (Math.round(x * 10) / 10).toFixed(1);

/** Prévisions horaires sur 3 jours, en cache 30 minutes. Retourne null en cas d'échec (mode dégradé). */
async function loadHourly(lat: number, lon: number, fetchImpl: typeof fetch): Promise<Hourly | null> {
  const key = `${round(lat)},${round(lon)}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < CACHE_MS) return hit.hourly;

  const url = new URL(FORECAST_URL);
  url.search = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    hourly: "apparent_temperature,precipitation_probability,weather_code,wind_speed_10m",
    timezone: "auto",
    forecast_days: "3",
  }).toString();

  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: "application/json" } });
    if (!res.ok) return hit?.hourly ?? null;
    const json = (await res.json()) as { hourly?: Hourly };
    if (!json.hourly?.time) return hit?.hourly ?? null;
    cache.set(key, { at: Date.now(), hourly: json.hourly });
    return json.hourly;
  } catch {
    return hit?.hourly ?? null; // données périmées plutôt que rien
  }
}

export async function getDayWeather(
  lat: number | null | undefined,
  lon: number | null | undefined,
  date: string,
  fetchImpl: typeof fetch = fetch,
): Promise<DayWeather | null> {
  if (lat == null || lon == null) return null;
  const hourly = await loadHourly(lat, lon, fetchImpl);
  return hourly ? summarizeDay(hourly, date) : null;
}

export type CityResult = { name: string; label: string; latitude: number; longitude: number; timezone: string };

export async function searchCities(query: string, fetchImpl: typeof fetch = fetch): Promise<CityResult[]> {
  const q = query.trim();
  if (q.length < 2) return [];
  const url = new URL(GEOCODING_URL);
  url.search = new URLSearchParams({ name: q, count: "6", language: "fr", format: "json" }).toString();
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) return [];
    const json = (await res.json()) as { results?: { name: string; latitude: number; longitude: number; country?: string; admin1?: string; timezone?: string }[] };
    return (json.results ?? []).map((r) => ({
      name: r.name,
      label: [r.name, r.admin1, r.country].filter(Boolean).join(", "),
      latitude: r.latitude,
      longitude: r.longitude,
      timezone: r.timezone ?? "Europe/Paris",
    }));
  } catch {
    return [];
  }
}

export function clearWeatherCache(): void {
  cache.clear();
}
