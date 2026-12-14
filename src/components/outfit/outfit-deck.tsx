"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { moreSuggestionsAction } from "@/modules/outfits/actions";
import type { OutfitView } from "@/modules/outfits/views";
import { OutfitBoard } from "./outfit-board";
import { OutfitCard } from "./outfit-card";

/** Tenue principale + autres idées en vignettes. Flèches du clavier pour passer de l'une à l'autre. */
export function OutfitDeck({ outfits, date, occasion, canWear, exhausted }: {
  outfits: OutfitView[]; date: string; occasion: string; canWear: boolean; exhausted: boolean;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [noMore, setNoMore] = useState(false);
  const current = Math.min(index, outfits.length - 1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.closest("input, textarea, select, dialog")) return;
      if (e.key === "ArrowRight") setIndex((i) => Math.min(outfits.length - 1, i + 1));
      if (e.key === "ArrowLeft") setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [outfits.length]);

  const selected = outfits[current];
  if (!selected) return null;
  const others = outfits.map((o, i) => ({ o, i })).filter(({ i }) => i !== current);

  function more() {
    start(async () => {
      const r = await moreSuggestionsAction({ date, occasion });
      if (!r.ok) { setError(r.error); return; }
      setError(null);
      if (r.added === 0) { setNoMore(true); return; }
      router.refresh();
      setIndex(outfits.length); // première nouvelle tenue
    });
  }

  return (
    <div>
      <div className="mb-6 flex items-center justify-between">
        <p className="label text-ink-muted">Proposition {current + 1} sur {outfits.length}</p>
        <div className="flex gap-1">
          <button aria-label="Tenue précédente" disabled={current === 0} onClick={() => setIndex(current - 1)} className="flex h-11 w-11 items-center justify-center disabled:opacity-30"><ChevronLeft size={22} strokeWidth={1.25} /></button>
          <button aria-label="Tenue suivante" disabled={current >= outfits.length - 1} onClick={() => setIndex(current + 1)} className="flex h-11 w-11 items-center justify-center disabled:opacity-30"><ChevronRight size={22} strokeWidth={1.25} /></button>
        </div>
      </div>

      <OutfitCard key={selected.id} outfit={selected} canWear={canWear} onDismissed={() => setIndex(0)} />

      {others.length > 0 && (
        <section className="mt-16 border-t border-stone pt-8">
          <h3 className="display-m mb-5">Autres idées</h3>
          <ul className="flex gap-6 overflow-x-auto pb-2">
            {others.map(({ o, i }) => (
              <li key={o.id} className="shrink-0">
                <button onClick={() => { setIndex(i); window.scrollTo({ top: 0, behavior: "smooth" }); }} className={cn("block text-left")} aria-label={`Voir ${o.title}`}>
                  <OutfitBoard items={o.items} compact />
                  <p className="mt-2 text-[14px]">{o.title}</p>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="mt-10">
        {exhausted || noMore ? (
          <p className="text-ink-muted">Tu as fait le tour de ce que ton dressing permet pour cette occasion. Ajoute des pièces pour de nouvelles idées.</p>
        ) : (
          <Button variant="quiet" disabled={pending} onClick={more}>{pending ? "Je cherche…" : "Encore d'autres propositions"}</Button>
        )}
        {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
      </div>
    </div>
  );
}
