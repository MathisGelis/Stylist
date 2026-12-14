import { OCCASIONS, type Occasion } from "@/modules/garments/constants";
import { imageUrl } from "@/modules/images/paths";
import type { ExampleView } from "@/modules/shopping/service";

const SEASON = { winter: "hiver", spring: "printemps", summer: "été", autumn: "automne" } as const;

/** Une tenue réelle rendue possible par la pièce évaluée (celle-ci apparaît en pointillés). */
export function ExampleStrip({ example }: { example: ExampleView }) {
  return (
    <div>
      <ul className="flex gap-1.5">
        {example.items.map((i, idx) => (
          <li key={`${i.garmentId ?? "new"}-${idx}`} className={i.garmentId ? "w-14 sm:w-16" : "w-14 sm:w-16"}>
            <span className={i.garmentId === null ? "relative block aspect-[4/5] rounded-sm border border-dashed border-olive bg-ivory" : "relative block aspect-[4/5] overflow-hidden rounded-sm bg-stone-soft"}>
              {i.imageId && (
                // eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés
                <img src={imageUrl(i.imageId, "thumb")} alt={i.title} loading="lazy" className="absolute inset-0 h-full w-full object-contain p-[8%]" />
              )}
              {i.garmentId === null && <span className="label absolute inset-0 flex items-center justify-center px-1 text-center text-[9px] leading-tight text-olive-deep">Nouvelle pièce</span>}
            </span>
          </li>
        ))}
      </ul>
      <p className="label mt-2 text-ink-muted">{OCCASIONS[example.occasion as Occasion] ?? example.occasion} · {SEASON[example.season]}</p>
    </div>
  );
}
