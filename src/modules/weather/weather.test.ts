import { beforeEach, describe, expect, it, vi } from "vitest";
import { conditionOf, summarizeDay, type Hourly } from "./parse";
import { clearWeatherCache, getDayWeather, searchCities } from "./service";

function hourly(date: string, f: (h: number) => { feels: number; rain: number; code: number; wind?: number }): Hourly {
  const time: string[] = [];
  const out: Hourly = { time, apparent_temperature: [], precipitation_probability: [], weather_code: [], wind_speed_10m: [] };
  for (let h = 0; h < 24; h++) {
    const v = f(h);
    time.push(`${date}T${String(h).padStart(2, "0")}:00`);
    out.apparent_temperature.push(v.feels);
    out.precipitation_probability.push(v.rain);
    out.weather_code.push(v.code);
    out.wind_speed_10m.push(v.wind ?? 10);
  }
  return out;
}

describe("summarizeDay", () => {
  it("résume température et pluie de l'après-midi", () => {
    const h = hourly("2026-12-14", (hr) => ({ feels: hr < 13 ? 6 : 11, rain: hr >= 13 && hr <= 17 ? 80 : 5, code: hr >= 13 && hr <= 17 ? 63 : 3 }));
    const d = summarizeDay(h, "2026-12-14")!;
    expect(d.feelsMin).toBe(6);
    expect(d.feelsMax).toBe(11);
    expect(d.rainProb).toBe(80);
    expect(d.summary).toBe("6 à 11 °C, pluie l'après-midi");
  });

  it("n'utilise que 8 h – 20 h : une nuit glaciale ne compte pas", () => {
    const h = hourly("2026-12-14", (hr) => ({ feels: hr < 7 ? -5 : 9, rain: 0, code: 3 }));
    const d = summarizeDay(h, "2026-12-14")!;
    expect(d.feelsMin).toBe(9);
    expect(d.summary).toBe("9 °C, nuageux");
  });

  it("pluie toute la journée, neige", () => {
    const rainy = summarizeDay(hourly("2026-12-14", () => ({ feels: 8, rain: 90, code: 61 })), "2026-12-14")!;
    expect(rainy.summary).toBe("8 °C, pluie toute la journée");
    const snowy = summarizeDay(hourly("2026-12-14", () => ({ feels: -1, rain: 70, code: 73 })), "2026-12-14")!;
    expect(snowy.summary).toBe("-1 °C, neige toute la journée");
  });

  it("retourne null sans données pour la date", () => {
    expect(summarizeDay(hourly("2026-12-14", () => ({ feels: 8, rain: 0, code: 0 })), "2026-12-20")).toBeNull();
  });

  it("classe les codes WMO", () => {
    expect(conditionOf(0).label).toBe("Ciel dégagé");
    expect(conditionOf(95).precip).toBe("storm");
    expect(conditionOf(66).precip).toBe("rain");
  });
});

describe("service météo (réseau simulé)", () => {
  beforeEach(() => clearWeatherCache());

  const body = { hourly: hourly("2026-12-14", () => ({ feels: 10, rain: 0, code: 1 })) };
  const ok = () => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));

  it("met en cache : un seul appel réseau pour deux lectures", async () => {
    const f = vi.fn(ok) as unknown as typeof fetch;
    await getDayWeather(48.86, 2.31, "2026-12-14", f);
    await getDayWeather(48.87, 2.32, "2026-12-14", f); // même case de 0,1°
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("mode dégradé : null quand l'API échoue, sans lever d'erreur", async () => {
    const f = vi.fn(() => Promise.reject(new Error("réseau"))) as unknown as typeof fetch;
    expect(await getDayWeather(48.85, 2.35, "2026-12-14", f)).toBeNull();
    const f500 = vi.fn(() => Promise.resolve(new Response("boom", { status: 500 }))) as unknown as typeof fetch;
    expect(await getDayWeather(40, 3, "2026-12-14", f500)).toBeNull();
  });

  it("sans coordonnées : null, aucun appel", async () => {
    const f = vi.fn() as unknown as typeof fetch;
    expect(await getDayWeather(null, null, "2026-12-14", f)).toBeNull();
    expect(f).not.toHaveBeenCalled();
  });

  it("géocodage", async () => {
    const f = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ results: [{ name: "Lyon", latitude: 45.75, longitude: 4.85, country: "France", admin1: "Auvergne-Rhône-Alpes", timezone: "Europe/Paris" }] }), { status: 200 }))) as unknown as typeof fetch;
    const r = await searchCities("Lyon", f);
    expect(r[0]).toMatchObject({ name: "Lyon", label: "Lyon, Auvergne-Rhône-Alpes, France" });
    expect(await searchCities("a", f)).toEqual([]);
  });
});
