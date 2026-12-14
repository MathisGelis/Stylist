"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import {
  CATEGORIES, COLOR_FAMILIES, COLOR_FAMILY_HEX, FORMALITY_LABELS, SUBCATEGORIES, type Category, type ColorFamily,
} from "@/modules/garments/constants";
import { evaluateDescriptionAction, updateWishSpecAction } from "@/modules/shopping/actions";

type Initial = { category: string | null; subcategory: string | null; colorFamily: string | null; formality: number | null };
const SHOPPABLE: Category[] = ["top", "bottom", "dress", "outerwear", "shoes", "accessory"];
const selectCls = "h-11 w-full rounded-sm border border-stone bg-paper px-3 text-[15px]";

/** Description d'une pièce (type, couleur, formalité) : pour évaluer un achat ou corriger une envie. */
export function SpecForm({ mode, itemId, initial, submitLabel }: { mode: "create" | "edit"; itemId?: string; initial?: Initial; submitLabel: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [category, setCategory] = useState<string>(initial?.category ?? "");
  const [subcategory, setSubcategory] = useState<string>(initial?.subcategory ?? "");
  const [family, setFamily] = useState<string>(initial?.colorFamily ?? "");
  const [formality, setFormality] = useState<number>(initial?.formality ?? 3);
  const [error, setError] = useState<string | null>(null);

  const subs = category in SUBCATEGORIES ? Object.entries(SUBCATEGORIES[category as Category]) : [];
  const ready = category && subcategory && family;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    start(async () => {
      const spec = { category, subcategory, colorFamily: family, formality };
      if (mode === "edit" && itemId) {
        const r = await updateWishSpecAction(itemId, spec);
        if (!r.ok) { setError(r.error); return; }
        router.refresh();
      } else {
        const r = await evaluateDescriptionAction(spec);
        if (!r.ok) { setError(r.error); return; }
        router.push(`/shopping/wishlist/${r.id}`);
      }
    });
  }

  return (
    <form onSubmit={submit} className="max-w-xl space-y-8">
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="block">
          <span className="label text-ink-muted">Catégorie</span>
          <select className={cn(selectCls, "mt-2")} value={category} onChange={(e) => { setCategory(e.target.value); setSubcategory(""); }} required>
            <option value="" disabled>Choisir</option>
            {SHOPPABLE.map((c) => <option key={c} value={c}>{CATEGORIES[c]}</option>)}
          </select>
        </label>
        <label className="block">
          <span className="label text-ink-muted">Type</span>
          <select className={cn(selectCls, "mt-2")} value={subcategory} onChange={(e) => setSubcategory(e.target.value)} required disabled={subs.length === 0}>
            <option value="" disabled>Choisir</option>
            {subs.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select>
        </label>
      </div>

      <div>
        <p className="label mb-3 text-ink-muted">Couleur</p>
        <ul className="grid grid-cols-5 gap-x-2 gap-y-4 sm:grid-cols-6">
          {(Object.keys(COLOR_FAMILIES) as ColorFamily[]).map((f) => (
            <li key={f}>
              <button type="button" aria-pressed={family === f} onClick={() => setFamily(f)} className="flex w-full flex-col items-center gap-1">
                <span className={cn("h-10 w-10 rounded-full border", family === f ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-ivory" : "border-stone")} style={{ background: COLOR_FAMILY_HEX[f] }} />
                <span className="text-[11px]">{COLOR_FAMILIES[f]}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <p className="label mb-3 text-ink-muted">Niveau d&apos;habillé</p>
        <div role="radiogroup" className="grid grid-cols-5 gap-1">
          {FORMALITY_LABELS.map((l, i) => (
            <button key={l} type="button" role="radio" aria-checked={formality === i + 1} onClick={() => setFormality(i + 1)}
              className={cn("min-h-11 rounded-sm px-1 text-[12px] leading-tight", formality === i + 1 ? "bg-ink text-ivory" : "bg-stone-soft hover:bg-stone")}>{l}</button>
          ))}
        </div>
      </div>

      {error && <p role="alert" className="text-danger">{error}</p>}
      <Button type="submit" disabled={pending || !ready}>{submitLabel}</Button>
    </form>
  );
}
