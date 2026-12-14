import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { GarmentForm, type FormGarment } from "@/components/garment/garment-form";
import { PendingRefresh } from "@/components/garment/pending-refresh";
import { AddPhoto } from "@/components/garment/add-photo";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import type { FieldSources } from "@/modules/garments/constants";
import { garmentTitle } from "@/modules/garments/labels";
import { getGarment, isShared } from "@/modules/garments/service";
import { imageUrl } from "@/modules/images/paths";
import { getOtherUser } from "@/modules/users/service";

export const dynamic = "force-dynamic";

export default async function GarmentPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const { id } = await params;
  const g = await getGarment(db(), actor.id, id);
  if (!g || g.archivedAt) notFound();

  const other = await getOtherUser(db(), actor.id);
  const isOwner = g.ownerId === actor.id;
  const isWearer = g.wearers.some((w) => w.userId === actor.id);
  const analysis = g.analyses[0]?.output as { confidence?: Record<string, number> } | undefined;

  const form: FormGarment = {
    id: g.id, category: g.category, subcategory: g.subcategory, pattern: g.pattern, fit: g.fit, length: g.length,
    formality: g.formality, warmth: g.warmth, materialLabel: g.materialLabel, materialEstimate: g.materialEstimate,
    brand: g.brand, size: g.size, notes: g.notes, favorite: g.favorite, availability: g.availability, status: g.status,
    seasons: g.seasons.map((s) => s.value), occasions: g.occasions.map((o) => o.value), styles: g.styles.map((s) => s.value),
    colors: g.colors.map((c) => ({ hex: c.hex, name: c.name, family: c.family })),
    fieldSources: g.fieldSources as FieldSources,
    confidence: analysis?.confidence ?? null,
    wearerIds: g.wearers.map((w) => w.userId),
    ownerId: g.ownerId,
  };

  const subtitle = isOwner
    ? isShared(g) ? `À toi · partagée avec ${g.wearers.find((w) => w.userId !== g.ownerId)?.user.name}` : "À toi"
    : `À ${g.owner.name}${isWearer ? " · tu peux la porter" : " · lecture seule"}`;

  return (
    <>
      <PendingRefresh active={g.status === "draft"} />
      <Link href="/wardrobe" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Dressing</Link>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20">
        <div className="lg:sticky lg:top-8 lg:self-start">
          <div className="relative aspect-[4/5] overflow-hidden rounded-sm bg-stone-soft" style={{ viewTransitionName: `garment-${g.id}` }}>
            {!g.primaryImageId && isOwner && <div className="absolute inset-0 flex items-center justify-center"><AddPhoto garmentId={g.id} /></div>}
            {g.primaryImageId && (
              // eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés
              <img src={imageUrl(g.primaryImageId, "display")} alt="" className="absolute inset-0 h-full w-full animate-fade-in object-contain p-[6%]" />
            )}
          </div>
        </div>
        <div>
          <p className="label mb-3 text-ink-muted">{subtitle}</p>
          <h1 className="display-l mb-10">{garmentTitle(g)}</h1>
          <GarmentForm
            key={g.updatedAt.toISOString()}
            garment={form}
            canEdit={isOwner}
            canSetAvailability={isOwner || isWearer}
            actorId={actor.id}
            other={other ? { id: other.id, name: other.name } : null}
          />
        </div>
      </div>
    </>
  );
}
