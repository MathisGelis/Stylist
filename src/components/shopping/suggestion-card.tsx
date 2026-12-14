"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { addToWishlistAction, dismissSuggestionAction } from "@/modules/shopping/actions";
import type { ExampleView } from "@/modules/shopping/service";
import type { PieceSpec } from "@/modules/shopping/spec";
import { ExampleStrip } from "./example-strip";

type Props = { keyId: string; title: string; spec: PieceSpec; score: number; word: string; reason: string | null; why: string; examples: ExampleView[] };

export function SuggestionCard({ keyId, title, spec, score, word, reason, why, examples }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  return (
    <article className="border-t border-stone py-10">
      <div className="flex flex-col gap-8 lg:flex-row lg:gap-16">
        <div className="lg:w-[44%]">
          <h3 className="display-m">{title}</h3>
          {reason && <p className="mt-3 text-ink-muted">{reason}</p>}
          <p className="mt-5 flex items-baseline gap-3">
            <span className="display-m">{score}</span>
            <span className="label text-ink-muted">sur 100 · {word}</span>
          </p>
          <p className="mt-2 text-[14px] text-ink-muted">{why}</p>
          <div className="mt-6 flex flex-wrap items-center gap-x-6">
            <Button variant="quiet" disabled={pending} onClick={() => start(async () => {
              const r = await addToWishlistAction(spec);
              if (!r.ok) { setError(r.error); return; }
              toast.show({ message: "Ajoutée à tes envies." });
              router.refresh();
            })}>Ajouter à mes envies</Button>
            <Button variant="link" className="text-ink-muted" disabled={pending} onClick={() => start(async () => { await dismissSuggestionAction(keyId); router.refresh(); })}>Pas intéressé</Button>
          </div>
          {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
        </div>
        <div className="min-w-0 flex-1">
          <p className="label mb-4 text-ink-muted">Tenues que cette pièce permettrait</p>
          <ul className="grid gap-6 sm:grid-cols-2">
            {examples.slice(0, 4).map((e, i) => <li key={i}><ExampleStrip example={e} /></li>)}
          </ul>
        </div>
      </div>
    </article>
  );
}
