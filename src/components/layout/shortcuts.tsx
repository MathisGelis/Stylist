"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Sheet } from "@/components/ui/sheet";

const GO: Record<string, [string, string]> = {
  h: ["/", "Aujourd'hui"], w: ["/wardrobe", "Dressing"], d: ["/discover", "Découvrir"], s: ["/shopping", "Shopping"],
  p: ["/profile", "Profil"], c: ["/couple", "Tenue à deux"], j: ["/outfits/journal", "Journal"],
};

/** Raccourcis clavier pour le bureau : « g » puis une lettre pour naviguer, « / » pour chercher, « ? » pour l'aide. */
export function Shortcuts() {
  const router = useRouter();
  const [help, setHelp] = useState(false);
  const pendingG = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true], dialog")) return;

      if (pendingG.current && Date.now() - pendingG.current < 1200) {
        pendingG.current = null;
        const dest = GO[e.key.toLowerCase()];
        if (dest) { e.preventDefault(); router.push(dest[0]); }
        return;
      }
      pendingG.current = null;
      if (e.key === "g") pendingG.current = Date.now();
      else if (e.key === "/") {
        const search = document.querySelector<HTMLInputElement>('input[name="q"]');
        if (search) { e.preventDefault(); search.focus(); }
      } else if (e.key === "?") setHelp(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <Sheet open={help} onClose={() => setHelp(false)} title="Raccourcis clavier">
      <dl className="space-y-3">
        {Object.entries(GO).map(([k, [, label]]) => (
          <div key={k} className="flex items-center justify-between gap-6">
            <dt className="text-ink-muted">{label}</dt>
            <dd><kbd className="rounded-sm bg-stone-soft px-2 py-1 text-[13px]">g</kbd> <kbd className="rounded-sm bg-stone-soft px-2 py-1 text-[13px]">{k}</kbd></dd>
          </div>
        ))}
        <div className="flex items-center justify-between gap-6"><dt className="text-ink-muted">Rechercher dans le dressing</dt><dd><kbd className="rounded-sm bg-stone-soft px-2 py-1 text-[13px]">/</kbd></dd></div>
        <div className="flex items-center justify-between gap-6"><dt className="text-ink-muted">Tenue précédente / suivante</dt><dd><kbd className="rounded-sm bg-stone-soft px-2 py-1 text-[13px]">←</kbd> <kbd className="rounded-sm bg-stone-soft px-2 py-1 text-[13px]">→</kbd></dd></div>
      </dl>
    </Sheet>
  );
}
