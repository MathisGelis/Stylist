"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Heart, ThumbsDown } from "lucide-react";
import { cn } from "@/lib/cn";
import { OCCASIONS, type Occasion } from "@/modules/garments/constants";
import { rateDuoAction, saveDuoAction } from "@/modules/couple/actions";
import type { PairingView } from "@/modules/couple/service";
import { OutfitBoard } from "@/components/outfit/outfit-board";
import { OutfitCard } from "@/components/outfit/outfit-card";

export function DuoCard({ pairing, canWear }: { pairing: PairingView; canWear: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const liked = pairing.myRating === 1;
  const saved = pairing.status === "saved";

  function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Une erreur est survenue.");
      else { setError(null); router.refresh(); }
    });
  }

  return (
    <article>
      <header className="mb-10 max-w-2xl">
        <p className="label mb-3 text-ink-muted">{OCCASIONS[pairing.occasion as Occasion] ?? pairing.occasion}</p>
        <h2 className="display-l">{pairing.title}</h2>
        <p className="mt-4 font-serif text-[22px] italic leading-snug">{pairing.explanation}</p>
      </header>

      <div className="grid gap-14 lg:grid-cols-2 lg:gap-16">
        <section aria-label="Ta tenue" className="min-w-0">
          <p className="label mb-4 text-ink-muted">Toi</p>
          <OutfitCard outfit={pairing.mine} canWear={canWear} compact />
        </section>

        <section aria-label={`Tenue de ${pairing.partnerName}`} className="min-w-0">
          <p className="label mb-4 text-ink-muted">{pairing.partnerName}</p>
          <h3 className="display-m mb-6">{pairing.partner.title}</h3>
          <OutfitBoard items={pairing.partner.items} />
          <p className="mt-6 max-w-2xl text-[16px] leading-relaxed">{pairing.partner.explanation}</p>
          <p className="mt-4 text-[13px] text-ink-muted">
            {pairing.partner.status === "worn" ? `${pairing.partnerName} porte cette tenue.` : `${pairing.partnerName} réagit à sa tenue depuis son propre profil.`}
          </p>
        </section>
      </div>

      <div className="mt-12 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-stone pt-6">
        <span className="label text-ink-muted">Le duo</span>
        <button aria-pressed={liked} disabled={pending} onClick={() => run(() => rateDuoAction(pairing.id, liked ? 0 : 1))}
          className={cn("inline-flex h-11 items-center gap-2 text-[15px]", liked ? "text-ink" : "text-ink-muted hover:text-ink")}>
          <Heart size={20} strokeWidth={1.25} fill={liked ? "currentColor" : "none"} />J&apos;aime ce duo
        </button>
        <button disabled={pending} onClick={() => run(() => rateDuoAction(pairing.id, -1))} className="inline-flex h-11 items-center gap-2 text-[15px] text-ink-muted hover:text-ink">
          <ThumbsDown size={20} strokeWidth={1.25} />Pas ce duo
        </button>
        <button aria-pressed={saved} disabled={pending} onClick={() => run(() => saveDuoAction(pairing.id))}
          className={cn("inline-flex h-11 items-center gap-2 text-[15px]", saved ? "text-ink" : "text-ink-muted hover:text-ink")}>
          <Bookmark size={20} strokeWidth={1.25} fill={saved ? "currentColor" : "none"} />{saved ? "Duo enregistré" : "Enregistrer le duo"}
        </button>
      </div>
      <p className="mt-3 text-[13px] text-ink-muted">Ton avis sur le duo ne modifie le profil de style de personne.</p>
      {error && <p role="alert" className="mt-4 text-danger">{error}</p>}
    </article>
  );
}

