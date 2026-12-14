"use client";

import { useEffect, useState, useTransition } from "react";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";
import { imageUrl } from "@/modules/images/paths";
import { replaceItemAction, swapOptionsAction } from "@/modules/outfits/actions";
import type { SwapOption } from "@/modules/outfits/service";
import { SLOT_LABELS, type Slot } from "@/modules/garments/constants";
import type { OutfitView } from "@/modules/outfits/views";
import { useRouter } from "next/navigation";

type Item = OutfitView["items"][number];

export function SwapSheet({ outfitId, item, onClose }: { outfitId: string; item: Item | null; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [result, setResult] = useState<{ key: string; options?: SwapOption[]; error?: string } | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const key = item ? `${outfitId}:${item.garmentId}` : null;
  const current = result && result.key === key ? result : null;
  const options = current?.options ?? null;
  const error = actionError ?? current?.error ?? null;

  useEffect(() => {
    if (!item || !key) return;
    let cancelled = false;
    swapOptionsAction(outfitId, item.garmentId).then((r) => {
      if (cancelled) return;
      setActionError(null);
      setResult(r.ok ? { key, options: r.options } : { key, error: r.error });
    });
    return () => { cancelled = true; };
  }, [outfitId, item, key]);

  function choose(o: SwapOption) {
    if (!item) return;
    const previous = item;
    start(async () => {
      const r = await replaceItemAction(outfitId, previous.garmentId, o.garmentId);
      if (!r.ok) { setActionError(r.error); return; }
      onClose();
      router.refresh();
      toast.show({
        message: "Pièce remplacée.",
        actionLabel: "Annuler",
        onAction: () => { void replaceItemAction(outfitId, o.garmentId, previous.garmentId).then(() => router.refresh()); },
      });
    });
  }

  const label = item ? (SLOT_LABELS[item.slot as Slot] ?? "pièce").toLowerCase() : "";
  return (
    <Sheet open={item !== null} onClose={onClose} title={item ? `Remplacer ${item.title.split(" · ")[0]!.toLowerCase()}` : "Remplacer"}>
      {error && <p role="alert" className="mb-4 text-danger">{error}</p>}
      {options === null && !error && <p className="text-ink-muted">Je cherche les meilleures alternatives…</p>}
      {options?.length === 0 && (
        <p className="text-ink-muted">Aucune autre pièce ne fonctionne ici avec le reste de la tenue ({label}).</p>
      )}
      <ul className="grid gap-5">
        {options?.map((o) => (
          <li key={o.garmentId}>
            <button disabled={pending} onClick={() => choose(o)} className="grid w-full grid-cols-[72px_1fr] items-center gap-4 text-left disabled:opacity-50">
              <span className="relative block aspect-[4/5] overflow-hidden rounded-sm bg-stone-soft">
                {o.imageId && (
                  // eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés
                  <img src={imageUrl(o.imageId, "thumb")} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-contain p-[8%]" />
                )}
              </span>
              <span>
                <span className="block text-[15px]">{o.title}</span>
                {o.reasonText && <span className="mt-1 block text-[13px] leading-snug text-ink-muted">{o.reasonText}</span>}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
