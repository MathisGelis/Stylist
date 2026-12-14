"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Heart, ThumbsDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { OCCASIONS, type Occasion } from "@/modules/garments/constants";
import {
  clearFeedbackAction, dislikeAction, likeAction, toggleSavedAction, undoWearAction, wearAction,
} from "@/modules/outfits/actions";
import type { OutfitView } from "@/modules/outfits/views";
import { OutfitBoard } from "./outfit-board";
import { SwapSheet } from "./swap-sheet";

const REASONS: [string, string][] = [
  ["colors", "Les couleurs"], ["too_formal", "Trop habillé"], ["too_casual", "Pas assez habillé"],
  ["not_my_style", "Pas mon style"], ["uncomfortable", "Inconfortable"], ["a_piece", "Une pièce en particulier"],
];

export function OutfitCard({ outfit, canWear, onDismissed, compact = false }: { outfit: OutfitView; canWear: boolean; onDismissed?: () => void; compact?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [swapItem, setSwapItem] = useState<OutfitView["items"][number] | null>(null);
  const [dislikeOpen, setDislikeOpen] = useState(false);
  const [reasons, setReasons] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const worn = outfit.status === "worn";
  const liked = outfit.rating === 1;
  const saved = outfit.status === "saved";

  function run(fn: () => Promise<{ ok: boolean } & { error?: string }>, after?: () => void) {
    start(async () => {
      const r = await fn();
      if (!r.ok) { setError(r.error ?? "Une erreur est survenue."); return; }
      setError(null);
      after?.();
      router.refresh();
    });
  }

  const wear = () =>
    run(() => wearAction(outfit.id), () =>
      toast.show({
        message: "Bonne journée. Tenue ajoutée au journal.",
        actionLabel: "Annuler",
        onAction: () => { void undoWearAction(outfit.id).then(() => router.refresh()); },
      }));

  return (
    <article>
      <header className="mb-6">
        <h2 className={compact ? "display-m" : "display-l"}>{outfit.title}</h2>
        {outfit.issues.length > 0 && (
          <p className="mt-2 text-ink-muted">
            Composition incomplète : {outfit.issues.map((i) => ({ MISSING_SHOES: "il manque des chaussures", MISSING_TOP: "il manque un haut", MISSING_BOTTOM: "il manque un bas", DUPLICATE_SLOT: "deux pièces au même endroit", ONEPIECE_WITH_TOP_BOTTOM: "une robe avec un haut ou un bas", UNKNOWN_GARMENT: "pièce indisponible" }[i] ?? i)).join(", ")}.
          </p>
        )}
      </header>

      <OutfitBoard items={outfit.items} onSelect={worn ? undefined : setSwapItem} />
      {!worn && <p className="mt-3 text-[13px] text-ink-muted">Touche une pièce pour la remplacer.</p>}

      <p className={compact ? "mt-6 max-w-2xl text-[16px] leading-relaxed" : "mt-8 max-w-2xl text-[17px] leading-relaxed"}>{outfit.explanation}</p>

      {outfit.details.length > 0 && (
        <details className="group mt-4 max-w-2xl">
          <summary className="label cursor-pointer list-none text-olive-deep underline underline-offset-4">Pourquoi ça marche</summary>
          <ul className="mt-3 space-y-2 text-[14px] text-ink-muted">
            {outfit.details.map((d) => <li key={d}>{d}</li>)}
          </ul>
        </details>
      )}

      {error && <p role="alert" className="mt-4 text-danger">{error}</p>}

      <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
        {canWear && !worn && <Button disabled={pending} onClick={wear}>Je la porte</Button>}
        {worn && (
          <>
            <p className="label text-olive-deep">Portée</p>
            <Button variant="link" disabled={pending} onClick={() => run(() => undoWearAction(outfit.id))}>Annuler</Button>
          </>
        )}
        <button
          aria-pressed={liked} disabled={pending}
          onClick={() => run(() => (liked ? clearFeedbackAction(outfit.id) : likeAction(outfit.id)))}
          className={cn("inline-flex h-11 items-center gap-2 text-[15px]", liked ? "text-ink" : "text-ink-muted hover:text-ink")}
        >
          <Heart size={20} strokeWidth={1.25} fill={liked ? "currentColor" : "none"} />J&apos;aime
        </button>
        {!worn && (
          <button disabled={pending} onClick={() => { setReasons([]); setDislikeOpen(true); }} className="inline-flex h-11 items-center gap-2 text-[15px] text-ink-muted hover:text-ink">
            <ThumbsDown size={20} strokeWidth={1.25} />Pas pour moi
          </button>
        )}
        <button
          aria-pressed={saved} disabled={pending || worn} onClick={() => run(() => toggleSavedAction(outfit.id))}
          className={cn("inline-flex h-11 items-center gap-2 text-[15px] disabled:opacity-40", saved ? "text-ink" : "text-ink-muted hover:text-ink")}
        >
          <Bookmark size={20} strokeWidth={1.25} fill={saved ? "currentColor" : "none"} />{saved ? "Enregistrée" : "Enregistrer"}
        </button>
      </div>

      <p className="label mt-8 text-ink-muted">
        {OCCASIONS[outfit.occasion as Occasion] ?? outfit.occasion}
        {outfit.weather?.summary ? ` · ${outfit.weather.summary}` : ""}
      </p>

      <SwapSheet outfitId={outfit.id} item={swapItem} onClose={() => setSwapItem(null)} />

      <Sheet open={dislikeOpen} onClose={() => setDislikeOpen(false)} title="Qu'est-ce qui ne va pas ?">
        <p className="mb-5 text-ink-muted">Facultatif : je ne la reproposerai plus pendant un moment.</p>
        <div className="flex flex-wrap gap-2">
          {REASONS.map(([k, l]) => (
            <Chip key={k} selected={reasons.includes(k)} className="h-10 text-[12px]" onClick={() => setReasons((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]))}>{l}</Chip>
          ))}
        </div>
        <div className="mt-8 flex justify-end">
          <Button disabled={pending} onClick={() => run(() => dislikeAction(outfit.id, reasons), () => { setDislikeOpen(false); onDismissed?.(); })}>Écarter cette tenue</Button>
        </div>
      </Sheet>
    </article>
  );
}
