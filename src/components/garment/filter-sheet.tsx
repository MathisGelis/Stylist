"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";

type Option = [value: string, label: string];
type Props = {
  scope: string;
  values: Record<string, string>;
  options: { category: Option[]; color: Option[]; season: Option[]; occasion: Option[]; style: Option[]; availability: Option[] };
  activeCount: number;
};

const FIELDS: [keyof Props["options"], string][] = [
  ["category", "Catégorie"], ["color", "Couleur"], ["season", "Saison"],
  ["occasion", "Occasion"], ["style", "Style"], ["availability", "Disponibilité"],
];

export function FilterSheet({ scope, values, options, activeCount }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button onClick={() => setOpen(true)} className="label inline-flex h-8 shrink-0 items-center gap-2 rounded-full bg-stone-soft px-4 hover:bg-stone">
        <SlidersHorizontal size={14} strokeWidth={1.5} />
        Filtres{activeCount > 0 ? ` · ${activeCount}` : ""}
      </button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Filtres">
        <form method="get" className="space-y-5">
          <input type="hidden" name="scope" value={scope} />
          {FIELDS.map(([name, label]) => (
            <label key={name} className="block">
              <span className="label text-ink-muted">{label}</span>
              <select
                name={name}
                defaultValue={values[name] ?? ""}
                className="mt-2 h-11 w-full rounded-sm border border-stone bg-paper px-3 text-[15px]"
              >
                <option value="">Toutes</option>
                {options[name].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </label>
          ))}
          <div className="flex items-center justify-between pt-2">
            <a href={`?scope=${scope}`} className="text-olive-deep underline underline-offset-4">Effacer</a>
            <Button type="submit">Afficher</Button>
          </div>
        </form>
      </Sheet>
    </>
  );
}
