"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { setManualSeasonAction } from "@/modules/colors/actions";
import { SEASONS, type SeasonKey } from "@/modules/colors/seasons";

const GROUPS = [["spring", "Printemps"], ["summer", "Été"], ["autumn", "Automne"], ["winter", "Hiver"]] as const;

export function SeasonPicker({ current }: { current: SeasonKey | null }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function pick(season: SeasonKey) {
    start(async () => {
      const r = await setManualSeasonAction({ season });
      if (!r.ok) { setError(r.error); return; }
      setOpen(false);
      router.refresh();
    });
  }

  return (
    <>
      <Button variant="link" onClick={() => setOpen(true)}>Choisir moi-même</Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Choisir ma famille">
        <p className="mb-6 text-ink-muted">Si tu connais déjà ta famille, ou si une autre te va mieux, choisis-la : ton choix prime sur l&apos;analyse.</p>
        {error && <p role="alert" className="mb-4 text-danger">{error}</p>}
        <div className="space-y-8">
          {GROUPS.map(([g, label]) => (
            <section key={g}>
              <h3 className="label mb-3 text-ink-muted">{label}</h3>
              <ul className="space-y-3">
                {SEASONS.filter((s) => s.group === g).map((s) => (
                  <li key={s.key}>
                    <button disabled={pending} onClick={() => pick(s.key)} className="block w-full text-left">
                      <span className="flex items-baseline justify-between gap-3">
                        <span className={s.key === current ? "text-[17px] underline underline-offset-4" : "text-[17px]"}>{s.label}</span>
                        <span className="text-[13px] text-ink-muted">{s.tagline}</span>
                      </span>
                      <span className="mt-2 flex h-5 overflow-hidden rounded-sm">
                        {s.colors.map(([n, hex]) => <span key={n} className="flex-1" style={{ background: hex }} />)}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </Sheet>
    </>
  );
}

import { resetColorProfileAction } from "@/modules/colors/actions";

export function ResetColors() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button variant="link" className="text-ink-muted" disabled={pending} onClick={() => { if (confirm("Effacer mon analyse de colorimétrie ?")) start(async () => { await resetColorProfileAction(); router.refresh(); }); }}>
      Effacer l&apos;analyse
    </Button>
  );
}
