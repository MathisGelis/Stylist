"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Chip, ChipRow } from "@/components/ui/chip";
import { cn } from "@/lib/cn";
import { OCCASIONS, SLOT_LABELS, type Occasion, type Slot } from "@/modules/garments/constants";
import { imageUrl } from "@/modules/images/paths";
import { createManualAction, evaluateManualAction } from "@/modules/outfits/actions";
import type { ManualEvaluation } from "@/modules/outfits/service";

export type Pickable = { id: string; slot: Slot; title: string; imageId: string | null };

const SLOTS: Slot[] = ["top", "mid", "bottom", "onepiece", "outer", "shoes", "accessory"];
const ISSUE_TEXT: Record<string, string> = {
  MISSING_SHOES: "il manque des chaussures", MISSING_TOP: "il manque un haut", MISSING_BOTTOM: "il manque un bas",
  DUPLICATE_SLOT: "deux pièces au même endroit", ONEPIECE_WITH_TOP_BOTTOM: "une robe avec un haut ou un bas", UNKNOWN_GARMENT: "pièce indisponible",
};

export function ComposeForm({ pieces, date, initialOccasion }: { pieces: Pickable[]; date: string; initialOccasion: Occasion }) {
  const router = useRouter();
  const [occasion, setOccasion] = useState<Occasion>(initialOccasion);
  const [picked, setPicked] = useState<string[]>([]);
  const [evaluated, setEvaluated] = useState<{ key: string; value: ManualEvaluation } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const seq = useRef(0);

  const key = `${occasion}|${picked.join(",")}`;
  const evaluation = evaluated && evaluated.key === key ? evaluated.value : null;

  useEffect(() => {
    if (picked.length === 0) return;
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      const r = await evaluateManualAction({ date, occasion, garmentIds: picked });
      if (mine !== seq.current) return;
      if (r.ok) { setEvaluated({ key, value: r.evaluation }); setError(null); } else setError(r.error);
    }, 350);
    return () => clearTimeout(timer);
  }, [picked, occasion, date, key]);

  function toggle(p: Pickable) {
    setPicked((prev) => {
      if (prev.includes(p.id)) return prev.filter((x) => x !== p.id);
      if (p.slot === "accessory") {
        const accessories = prev.filter((id) => pieces.find((x) => x.id === id)?.slot === "accessory");
        return accessories.length >= 2 ? prev : [...prev, p.id];
      }
      // Un seul élément par emplacement ; une robe remplace haut et bas.
      const drop = (id: string) => {
        const s = pieces.find((x) => x.id === id)?.slot;
        if (s === p.slot) return true;
        if (p.slot === "onepiece") return s === "top" || s === "bottom";
        if ((p.slot === "top" || p.slot === "bottom") && s === "onepiece") return true;
        return false;
      };
      return [...prev.filter((id) => !drop(id)), p.id];
    });
  }

  function save() {
    start(async () => {
      const r = await createManualAction({ date, occasion, garmentIds: picked });
      if (!r.ok) { setError(r.error); return; }
      router.push(`/outfits/${r.outfitId}`);
    });
  }

  return (
    <div className="grid gap-12 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:gap-20">
      <div className="min-w-0 space-y-10">
        <ChipRow>
          {(Object.keys(OCCASIONS) as Occasion[]).map((o) => <Chip key={o} selected={o === occasion} onClick={() => setOccasion(o)}>{OCCASIONS[o]}</Chip>)}
        </ChipRow>
        {SLOTS.map((slot) => {
          const list = pieces.filter((p) => p.slot === slot);
          if (list.length === 0) return null;
          return (
            <section key={slot}>
              <h2 className="label mb-3 font-sans text-ink-muted">{SLOT_LABELS[slot]}{slot === "accessory" ? " (2 maximum)" : ""}</h2>
              <ul className="-mx-5 flex gap-3 overflow-x-auto px-5 pb-2 md:mx-0 md:px-0">
                {list.map((p) => {
                  const on = picked.includes(p.id);
                  return (
                    <li key={p.id} className="w-24 shrink-0 sm:w-28">
                      <button aria-pressed={on} onClick={() => toggle(p)} className="block w-full text-left">
                        <span className={cn("relative block aspect-[4/5] overflow-hidden rounded-sm bg-stone-soft ring-offset-2 ring-offset-ivory", on && "ring-2 ring-ink")}>
                          {p.imageId && (
                            // eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés
                            <img src={imageUrl(p.imageId, "thumb")} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-contain p-[8%]" />
                          )}
                        </span>
                        <span className="mt-1 block truncate text-[13px]">{p.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })}
      </div>

      <aside className="min-w-0 lg:sticky lg:top-8 lg:self-start">
        {picked.length === 0 ? (
          <p className="text-ink-muted">Choisis quelques pièces : je te dirai ce qui fonctionne et pourquoi.</p>
        ) : (
          <>
            <h2 className="display-m">{evaluation?.title ?? "…"}</h2>
            {evaluation && (
              <>
                {evaluation.issues.length > 0 && (
                  <p className="mt-3 text-ink-muted">À compléter : {evaluation.issues.map((i) => ISSUE_TEXT[i] ?? i).join(", ")}.</p>
                )}
                <p className="mt-4 text-[17px] leading-relaxed">{evaluation.explanation || "Ajoute des pièces pour obtenir une analyse."}</p>
                {evaluation.details.length > 1 && (
                  <ul className="mt-4 space-y-2 text-[14px] text-ink-muted">{evaluation.details.map((d) => <li key={d}>{d}</li>)}</ul>
                )}
              </>
            )}
            {error && <p role="alert" className="mt-4 text-danger">{error}</p>}
            <Button className="mt-8" disabled={pending || picked.length < 2} onClick={save}>Enregistrer cette tenue</Button>
          </>
        )}
      </aside>
    </div>
  );
}
