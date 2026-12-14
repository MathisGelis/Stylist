import Link from "next/link";
import { Heart, Users } from "lucide-react";
import { AVAILABILITIES, type Availability } from "@/modules/garments/constants";
import { garmentTitle } from "@/modules/garments/labels";
import { imageUrl } from "@/modules/images/paths";

type Tile = {
  id: string;
  ownerId: string;
  category: string | null;
  subcategory: string | null;
  favorite: boolean;
  availability: string;
  status: string;
  primaryImageId: string | null;
  colors: { family: string; rank: number }[];
  wearers: { userId: string }[];
};

export function GarmentTile({ garment }: { garment: Tile }) {
  const shared = garment.wearers.some((w) => w.userId !== garment.ownerId);
  const draft = garment.status === "draft";
  const unavailable = garment.availability !== "available";

  return (
    <Link href={`/wardrobe/${garment.id}`} className="group block" data-testid="garment-tile">
      <div className="relative aspect-[4/5] overflow-hidden rounded-sm bg-stone-soft" style={{ viewTransitionName: `garment-${garment.id}` }}>
        {garment.primaryImageId && (
          // eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés (voir TECHNICAL_ARCHITECTURE § 3.5)
          <img
            src={imageUrl(garment.primaryImageId, "thumb")}
            alt=""
            loading="lazy"
            decoding="async"
            className="absolute inset-0 h-full w-full animate-fade-in object-contain p-[8%] transition-transform duration-[400ms] group-hover:scale-[1.02]"
          />
        )}
        {draft && (
          <div className="absolute inset-x-0 bottom-0 bg-ivory/90 px-3 py-2">
            <p className="label text-ink-muted">Analyse…</p>
            <div className="mt-2 h-px w-full overflow-hidden bg-stone"><div className="h-px w-1/3 animate-[pulse_1.4s_ease-in-out_infinite] bg-olive" /></div>
          </div>
        )}
        <div className="absolute right-2 top-2 flex items-center gap-1.5 text-ink">
          {garment.favorite && <Heart size={16} strokeWidth={1.25} fill="currentColor" aria-label="Favori" />}
          {shared && <Users size={16} strokeWidth={1.25} aria-label="Partagée" />}
        </div>
        {garment.status === "to_review" && <span className="absolute left-3 top-3 h-2 w-2 rounded-full bg-olive" aria-label="À vérifier" />}
      </div>
      <p className="mt-2 truncate text-[14px] leading-snug">{garmentTitle(garment)}</p>
      {unavailable && <p className="label mt-0.5 text-ink-muted">{AVAILABILITIES[garment.availability as Availability] ?? ""}</p>}
    </Link>
  );
}
