"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { moreDuosAction } from "@/modules/couple/actions";
import type { PairingView } from "@/modules/couple/service";
import { DuoCard } from "./duo-card";

export function DuoDeck({ pairings, date, occasion, canWear, exhausted }: { pairings: PairingView[]; date: string; occasion: string; canWear: boolean; exhausted: boolean }) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [noMore, setNoMore] = useState(false);
  const current = Math.min(index, pairings.length - 1);
  const selected = pairings[current];
  if (!selected) return null;

  function more() {
    start(async () => {
      const r = await moreDuosAction({ date, occasion });
      if (!r.ok) { setError(r.error); return; }
      setError(null);
      if (r.added === 0) { setNoMore(true); return; }
      router.refresh();
      setIndex(pairings.length);
    });
  }

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <p className="label text-ink-muted">Duo {current + 1} sur {pairings.length}</p>
        <div className="flex gap-1">
          <button aria-label="Duo précédent" disabled={current === 0} onClick={() => setIndex(current - 1)} className="flex h-11 w-11 items-center justify-center disabled:opacity-30"><ChevronLeft size={22} strokeWidth={1.25} /></button>
          <button aria-label="Duo suivant" disabled={current >= pairings.length - 1} onClick={() => setIndex(current + 1)} className="flex h-11 w-11 items-center justify-center disabled:opacity-30"><ChevronRight size={22} strokeWidth={1.25} /></button>
        </div>
      </div>
      <DuoCard key={selected.id} pairing={selected} canWear={canWear} />
      <div className="mt-12">
        {exhausted || noMore ? (
          <p className="text-ink-muted">Je n&apos;ai plus de nouveau duo à te proposer pour cette occasion avec les pièces disponibles.</p>
        ) : (
          <Button variant="quiet" disabled={pending} onClick={more}>{pending ? "Je cherche…" : "Autre paire"}</Button>
        )}
        {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
      </div>
    </div>
  );
}
