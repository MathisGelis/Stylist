"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { cn } from "@/lib/cn";
import { toggleLikedAction } from "@/modules/colors/actions";
import { COLOR_FAMILIES, COLOR_FAMILY_HEX, type ColorFamily } from "@/modules/garments/constants";

export function LikedPaletteEditor({ liked }: { liked: ColorFamily[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [local, setLocal] = useState<ColorFamily[]>(liked);

  function toggle(f: ColorFamily) {
    const on = !local.includes(f);
    setLocal(on ? [...local, f] : local.filter((x) => x !== f));
    start(async () => { await toggleLikedAction(f, on); router.refresh(); });
  }

  return (
    <ul className="grid grid-cols-4 gap-x-3 gap-y-5 sm:grid-cols-6 md:grid-cols-9">
      {(Object.keys(COLOR_FAMILIES) as ColorFamily[]).map((f) => {
        const on = local.includes(f);
        return (
          <li key={f}>
            <button disabled={pending} aria-pressed={on} onClick={() => toggle(f)} className="flex w-full flex-col items-center gap-1.5">
              <span className={cn("flex h-11 w-11 items-center justify-center rounded-full border transition-shadow", on ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-ivory" : "border-stone")} style={{ background: COLOR_FAMILY_HEX[f] }}>
                {on && <Check size={16} strokeWidth={1.75} className={["white", "cream", "beige", "yellow", "pink"].includes(f) ? "text-ink" : "text-ivory"} />}
              </span>
              <span className="text-[12px]">{COLOR_FAMILIES[f]}</span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
