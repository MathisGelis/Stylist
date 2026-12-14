import { cn } from "@/lib/cn";
import { SLOT_LABELS, AVAILABILITIES, type Availability, type Slot } from "@/modules/garments/constants";
import { imageUrl } from "@/modules/images/paths";
import type { OutfitView } from "@/modules/outfits/views";

const ORDER: Slot[] = ["onepiece", "top", "mid", "bottom", "outer", "shoes", "accessory"];

type Item = OutfitView["items"][number];

/** Planche éditoriale : une pièce principale en grand, les autres en retrait. Interactive si `onSelect` est fourni. */
export function OutfitBoard({
  items, onSelect, compact = false,
}: {
  items: Item[];
  onSelect?: (item: Item) => void;
  compact?: boolean;
}) {
  const sorted = [...items].sort((a, b) => ORDER.indexOf(a.slot as Slot) - ORDER.indexOf(b.slot as Slot));
  const [hero, ...rest] = sorted;
  if (!hero) return null;

  if (compact) {
    return (
      <ul className="flex gap-1.5">
        {sorted.slice(0, 6).map((i) => (
          <li key={i.garmentId} className="relative aspect-[4/5] w-12 overflow-hidden rounded-sm bg-stone-soft sm:w-14">
            {i.imageId && (
              // eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés
              <img src={imageUrl(i.imageId, "thumb")} alt={i.title} loading="lazy" className="absolute inset-0 h-full w-full object-contain p-[8%]" />
            )}
          </li>
        ))}
      </ul>
    );
  }

  const tile = (i: Item, big: boolean) => {
    const unavailable = i.availability !== "available";
    const inner = (
      <>
        {/* Pièce principale : 4:5. Autres pièces : mobile 4:5 ; desktop, elles remplissent la hauteur de la pièce principale. */}
        <div className={cn("relative overflow-hidden rounded-sm bg-stone-soft", big ? "aspect-[4/5]" : "aspect-[4/5] md:aspect-auto md:min-h-0 md:flex-1")}>
          {i.imageId && (
            // eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés
            <img
              src={imageUrl(i.imageId, big ? "display" : "thumb")}
              alt={i.title}
              loading={big ? "eager" : "lazy"}
              decoding="async"
              className="absolute inset-0 h-full w-full animate-fade-in object-contain p-[8%] transition-transform duration-[400ms] group-hover:scale-[1.02]"
            />
          )}
          {unavailable && (
            <span className="label absolute inset-x-0 bottom-0 bg-ivory/90 px-3 py-1.5 text-danger">
              {AVAILABILITIES[i.availability as Availability] ?? "Indisponible"}
            </span>
          )}
        </div>
        <p className="label mt-2 text-ink-muted">{SLOT_LABELS[i.slot as Slot] ?? i.slot}</p>
        <p className="truncate text-[14px] leading-snug">{i.title}</p>
        {onSelect && <span className="sr-only">, remplacer</span>}
      </>
    );
    const cls = cn("group flex w-full flex-col text-left", !big && "md:h-full");
    return onSelect ? (
      <button type="button" onClick={() => onSelect(i)} className={cls}>{inner}</button>
    ) : (
      <div className={cls}>{inner}</div>
    );
  };

  const rows = Math.max(1, Math.ceil(rest.length / 2));
  return (
    <div
      className="grid grid-cols-2 gap-x-3 gap-y-5 md:grid-cols-[1.4fr_1fr_1fr] md:gap-x-5 md:[grid-template-rows:repeat(var(--rows),minmax(0,1fr))]"
      style={{ "--rows": rows } as React.CSSProperties}
    >
      <div className="col-span-2 md:col-span-1 md:[grid-row:span_var(--rows)]">
        {tile(hero, true)}
      </div>
      {rest.map((i) => <div key={i.garmentId} className="md:min-h-0">{tile(i, false)}</div>)}
    </div>
  );
}
