"use client";

import { useTransition } from "react";
import { Button } from "@/components/ui/button";
import { confirmLearnedAction, rejectLearnedAction, restoreLearnedAction } from "@/modules/profile/learning-actions";

type Item = { dimension: string; key: string; text: string };

export function LearnedList({ items, ignored }: { items: Item[]; ignored: { id: string; text: string }[] }) {
  const [pending, start] = useTransition();
  return (
    <div>
      {items.length === 0 ? (
        <p className="text-ink-muted">Rien de nouveau pour l&apos;instant. Aime ou écarte quelques tenues, et je te dirai ce que j&apos;ai remarqué.</p>
      ) : (
        <ul className="divide-y divide-stone border-y border-stone">
          {items.map((i) => (
            <li key={`${i.dimension}:${i.key}`} className="flex flex-col gap-2 py-4 sm:flex-row sm:items-center sm:justify-between">
              <p>{i.text}</p>
              <div className="flex gap-4">
                <Button variant="link" disabled={pending} onClick={() => start(() => confirmLearnedAction({ dimension: i.dimension, key: i.key }))}>C&apos;est juste</Button>
                <Button variant="link" disabled={pending} className="text-ink-muted" onClick={() => start(() => rejectLearnedAction({ dimension: i.dimension, key: i.key }))}>Pas vraiment</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {ignored.length > 0 && (
        <details className="mt-6">
          <summary className="label cursor-pointer text-ink-muted">Éléments écartés ({ignored.length})</summary>
          <ul className="mt-3 space-y-1 text-[14px] text-ink-muted">
            {ignored.map((i) => (
              <li key={i.id} className="flex items-center justify-between gap-4">
                <span>{i.text}</span>
                <Button variant="link" className="h-9" disabled={pending} onClick={() => start(() => restoreLearnedAction(i.id))}>Rétablir</Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
