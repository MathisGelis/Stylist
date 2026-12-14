"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus, X } from "lucide-react";
import { FITS, STYLES } from "@/modules/garments/constants";
import { editTagAction } from "@/modules/inspirations/actions";

type Tag = { dimension: string; key: string };

const LABEL = (t: Tag) => (t.dimension === "style" ? (STYLES as Record<string, string>)[t.key] : t.dimension === "fit" ? (FITS as Record<string, string>)[t.key] : t.key) ?? t.key;
const GROUPS: [string, string][] = [["style", "Styles"], ["fit", "Coupes"], ["color", "Couleurs"]];

export function InspirationTags({ id, tags }: { id: string; tags: Tag[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [adding, setAdding] = useState<string | null>(null);
  const [color, setColor] = useState("");

  function edit(action: "add" | "remove", tag: Tag) {
    start(async () => { await editTagAction(id, { action, ...tag }); setAdding(null); setColor(""); router.refresh(); });
  }

  return (
    <div className="space-y-6">
      {GROUPS.map(([dim, title]) => {
        const mine = tags.filter((t) => t.dimension === dim);
        const options = dim === "style" ? Object.entries(STYLES) : dim === "fit" ? Object.entries(FITS) : [];
        const available = options.filter(([k]) => !mine.some((t) => t.key === k));
        return (
          <div key={dim}>
            <h3 className="label mb-2 text-ink-muted">{title}</h3>
            <ul className="flex flex-wrap gap-2">
              {mine.map((t) => (
                <li key={t.key} className="inline-flex items-center gap-1 rounded-full bg-stone-soft py-1 pl-3 pr-1 text-[14px]">
                  {LABEL(t)}
                  <button aria-label={`Retirer ${LABEL(t)}`} disabled={pending} onClick={() => edit("remove", t)} className="flex h-7 w-7 items-center justify-center"><X size={14} strokeWidth={1.5} /></button>
                </li>
              ))}
              <li>
                {adding === dim ? (
                  dim === "color" ? (
                    <form onSubmit={(e) => { e.preventDefault(); if (color.trim()) edit("add", { dimension: dim, key: color.trim().toLowerCase() }); }} className="flex gap-2">
                      <input autoFocus value={color} onChange={(e) => setColor(e.target.value)} placeholder="ex. camel" maxLength={40} className="h-9 w-32 rounded-sm border border-stone bg-paper px-2 text-[14px]" aria-label="Nouvelle couleur" />
                    </form>
                  ) : (
                    <select autoFocus defaultValue="" onChange={(e) => e.target.value && edit("add", { dimension: dim, key: e.target.value })} onBlur={() => setAdding(null)} className="h-9 rounded-sm border border-stone bg-paper px-2 text-[14px]" aria-label={`Ajouter ${title.toLowerCase()}`}>
                      <option value="" disabled>Choisir</option>
                      {available.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
                    </select>
                  )
                ) : (
                  <button onClick={() => setAdding(dim)} className="label inline-flex h-9 items-center gap-1 text-olive-deep underline underline-offset-4"><Plus size={14} strokeWidth={1.5} />Ajouter</button>
                )}
              </li>
            </ul>
          </div>
        );
      })}
    </div>
  );
}
