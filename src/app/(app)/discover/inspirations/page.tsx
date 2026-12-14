import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { PendingRefresh } from "@/components/garment/pending-refresh";
import { AddInspiration } from "@/components/profile/add-inspiration";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { imageUrl } from "@/modules/images/paths";
import { listInspirations } from "@/modules/inspirations/service";

export const metadata = { title: "Inspirations" };
export const dynamic = "force-dynamic";

export default async function InspirationsPage() {
  const actor = await requireActor();
  const items = await listInspirations(db(), actor.id);
  return (
    <>
      <PendingRefresh active={items.some((i) => i.analysisStatus === "pending")} />
      <Link href="/discover" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Découvrir</Link>
      <PageHeader eyebrow="Découvrir" title="Inspirations" actions={<AddInspiration />} />
      {items.length === 0 ? (
        <section className="mx-auto max-w-md py-16 text-center">
          <h2 className="display-m">Rassemble ici les silhouettes qui te parlent.</h2>
          <p className="mt-3 text-ink-muted">Captures d&apos;écran, photos, Pinterest.</p>
        </section>
      ) : (
        <ul className="columns-2 gap-3 md:columns-3 md:gap-4 lg:columns-4">
          {items.map((i, n) => (
            <li key={i.id} className="mb-3 break-inside-avoid md:mb-4">
              <Link href={`/discover/inspirations/${i.id}`} aria-label={`Inspiration ${items.length - n}`} className="relative block overflow-hidden rounded-sm bg-stone-soft">
                {/* eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés */}
                <img src={imageUrl(i.imageId, "thumb")} alt="" loading="lazy" width={i.image.width} height={i.image.height} className="h-auto w-full animate-fade-in" />
                {i.analysisStatus === "pending" && <span className="label absolute inset-x-0 bottom-0 bg-ivory/90 px-3 py-1.5 text-ink-muted">Analyse…</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
