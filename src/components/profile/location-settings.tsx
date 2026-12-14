"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { searchCitiesAction, setLocationAction, setPreferencesAction } from "@/modules/users/settings-actions";
import type { CityResult } from "@/modules/weather/service";

export function LocationSettings({ current, noRepeatYesterday }: { current: string | null; noRepeatYesterday: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<CityResult[] | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [repeat, setRepeat] = useState(noRepeatYesterday);

  function search(e: React.FormEvent) {
    e.preventDefault();
    start(async () => setResults(await searchCitiesAction(query)));
  }

  function choose(c: CityResult) {
    start(async () => {
      const r = await setLocationAction({ label: c.label, latitude: c.latitude, longitude: c.longitude, timezone: c.timezone });
      setMessage(r.ok ? `Ville enregistrée : ${c.label}.` : "Impossible d'enregistrer la ville.");
      setResults(null);
      setQuery("");
      router.refresh();
    });
  }

  function geolocate() {
    if (!navigator.geolocation) { setMessage("La position n'est pas disponible sur cet appareil."); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => start(async () => {
        const r = await setLocationAction({ label: "Ma position", latitude: pos.coords.latitude, longitude: pos.coords.longitude });
        setMessage(r.ok ? "Position enregistrée." : "Impossible d'enregistrer la position.");
        router.refresh();
      }),
      () => setMessage("Position refusée ou indisponible."),
      { timeout: 10_000 },
    );
  }

  return (
    <div className="max-w-xl space-y-10">
      <section>
        <h2 className="label mb-3 text-ink-muted">Ville pour la météo</h2>
        <p className="mb-4">{current ?? "Aucune ville choisie."}</p>
        <form onSubmit={search} className="flex gap-2">
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Rechercher une ville" aria-label="Rechercher une ville"
            className="h-11 min-w-0 flex-1 rounded-sm border border-stone bg-paper px-3 text-[15px]" />
          <Button type="submit" variant="quiet" disabled={pending || query.trim().length < 2}>Chercher</Button>
        </form>
        <Button variant="link" className="mt-2" onClick={geolocate}><MapPin size={16} strokeWidth={1.25} />Utiliser ma position</Button>
        {results && (
          <ul className="mt-4 divide-y divide-stone border-y border-stone">
            {results.length === 0 && <li className="py-3 text-ink-muted">Aucun résultat (ou service météo indisponible).</li>}
            {results.map((c) => (
              <li key={`${c.latitude},${c.longitude}`}>
                <button onClick={() => choose(c)} className="w-full py-3 text-left hover:text-olive-deep">{c.label}</button>
              </li>
            ))}
          </ul>
        )}
        {message && <p role="status" className="mt-3 text-[14px] text-ink-muted">{message}</p>}
        <p className="mt-4 text-[13px] text-ink-muted">Données météo : <a className="underline underline-offset-4" href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> (CC BY 4.0). Seules les coordonnées approximatives de la ville sont envoyées.</p>
      </section>

      <section>
        <h2 className="label mb-3 text-ink-muted">Suggestions</h2>
        <label className="flex min-h-11 cursor-pointer items-center gap-3">
          <input type="checkbox" className="h-5 w-5 accent-[#5f6257]" checked={repeat}
            onChange={(e) => { setRepeat(e.target.checked); start(async () => { await setPreferencesAction({ noRepeatYesterday: e.target.checked }); }); }} />
          <span>Ne pas reproposer ce que j&apos;ai porté hier</span>
        </label>
      </section>
    </div>
  );
}
