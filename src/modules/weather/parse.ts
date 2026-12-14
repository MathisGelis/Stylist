import type { Weather } from "@/modules/styling/types";

export type Hourly = {
  time: string[]; // « 2026-12-14T08:00 » (heure locale du lieu)
  apparent_temperature: number[];
  precipitation_probability: number[];
  weather_code: number[];
  wind_speed_10m: number[];
};

export type DayWeather = Weather & {
  tempMin: number;
  tempMax: number;
  code: number;
  /** « 9 °C, pluie l'après-midi » */
  summary: string;
  /** « Pluie », « Nuageux »… */
  condition: string;
};

const FROM_HOUR = 8;
const TO_HOUR = 20;

export function conditionOf(code: number): { label: string; precip: "rain" | "snow" | "storm" | null } {
  if (code === 0) return { label: "Ciel dégagé", precip: null };
  if (code <= 2) return { label: "Éclaircies", precip: null };
  if (code === 3) return { label: "Nuageux", precip: null };
  if (code === 45 || code === 48) return { label: "Brouillard", precip: null };
  if (code >= 51 && code <= 57) return { label: "Bruine", precip: "rain" };
  if (code >= 61 && code <= 67) return { label: "Pluie", precip: "rain" };
  if (code >= 71 && code <= 77) return { label: "Neige", precip: "snow" };
  if (code >= 80 && code <= 82) return { label: "Averses", precip: "rain" };
  if (code === 85 || code === 86) return { label: "Averses de neige", precip: "snow" };
  if (code >= 95) return { label: "Orage", precip: "storm" };
  return { label: "Variable", precip: null };
}

const period = (h: number) => (h < 12 ? "le matin" : h < 18 ? "l'après-midi" : "en soirée");

/** Synthèse d'une journée entre 8 h et 20 h. Retourne null si aucune donnée pour cette date. */
export function summarizeDay(hourly: Hourly, date: string): DayWeather | null {
  const rows: { hour: number; feels: number; rain: number; code: number; wind: number }[] = [];
  hourly.time.forEach((t, i) => {
    if (!t.startsWith(date)) return;
    const hour = Number(t.slice(11, 13));
    if (hour < FROM_HOUR || hour > TO_HOUR) return;
    const feels = hourly.apparent_temperature[i];
    if (feels === undefined || feels === null || Number.isNaN(feels)) return;
    rows.push({
      hour, feels,
      rain: hourly.precipitation_probability[i] ?? 0,
      code: hourly.weather_code[i] ?? 0,
      wind: hourly.wind_speed_10m[i] ?? 0,
    });
  });
  if (rows.length === 0) return null;

  const feelsMin = Math.min(...rows.map((r) => r.feels));
  const feelsMax = Math.max(...rows.map((r) => r.feels));
  const rainProb = Math.max(...rows.map((r) => r.rain));
  const wind = Math.max(...rows.map((r) => r.wind));
  // Code le plus « sévère » de la journée (les codes WMO croissent avec la gravité des précipitations).
  const code = Math.max(...rows.map((r) => r.code));
  const cond = conditionOf(code);

  const wet = rows.filter((r) => r.rain >= 50 || conditionOf(r.code).precip !== null);
  let precipText = "";
  if (wet.length > 0) {
    const kind = cond.precip === "snow" ? "neige" : cond.precip === "storm" ? "orage" : "pluie";
    const periods = [...new Set(wet.map((r) => period(r.hour)))];
    precipText = wet.length >= rows.length * 0.7 ? `${kind} toute la journée` : `${kind} ${periods.length === 1 ? periods[0] : periods[0]}`;
  }

  const lo = Math.round(feelsMin);
  const hi = Math.round(feelsMax);
  const temp = lo === hi ? `${lo} °C` : `${lo} à ${hi} °C`;
  const tail = precipText || cond.label.toLowerCase();

  return {
    feelsMin, feelsMax, rainProb, wind, code,
    tempMin: feelsMin, tempMax: feelsMax,
    condition: cond.label,
    summary: `${temp}, ${tail}`,
  };
}
