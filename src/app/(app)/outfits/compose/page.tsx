import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { EmptyState } from "@/components/empty/empty-state";
import { ComposeForm, type Pickable } from "@/components/outfit/compose-form";
import { PageHeader } from "@/components/layout/page-header";
import { todayIn } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { garmentTitle } from "@/modules/garments/labels";
import { listWearable } from "@/modules/outfits/context";
import { defaultOccasion } from "@/modules/outfits/occasions";
import { getStyleProfile } from "@/modules/profile/service";
import { EXCLUDED_CATEGORIES, slotFor } from "@/modules/styling";

export const metadata = { title: "Composer une tenue" };
export const dynamic = "force-dynamic";

export default async function ComposePage() {
  const actor = await requireActor();
  const user = await db().user.findUniqueOrThrow({ where: { id: actor.id }, select: { timezone: true } });
  const date = todayIn(user.timezone);
  const rows = await listWearable(db(), actor.id, date);
  const pieces: Pickable[] = rows.flatMap((g) => {
    const slot = slotFor(g.category, g.subcategory);
    if (!slot || !g.category || EXCLUDED_CATEGORIES.includes(g.category)) return [];
    return [{ id: g.id, slot, title: garmentTitle(g), imageId: g.primaryImageId }];
  });
  const { answers } = await getStyleProfile(db(), actor.id);

  return (
    <>
      <Link href="/" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Aujourd&apos;hui</Link>
      <PageHeader eyebrow="Tenues" title="Composer moi-même" subtitle="Assemble tes pièces disponibles. L'analyse se met à jour au fil de tes choix." />
      {pieces.length === 0 ? (
        <EmptyState title="Aucune pièce disponible." text="Ajoute des pièces ou vérifie leur disponibilité." action={{ label: "Ajouter une pièce", href: "/wardrobe/new" }} />
      ) : (
        <ComposeForm pieces={pieces} date={date} initialOccasion={defaultOccasion(date, answers)} />
      )}
    </>
  );
}
