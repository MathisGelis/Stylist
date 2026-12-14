import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PendingRefresh } from "@/components/garment/pending-refresh";
import { DeleteInspiration } from "@/components/profile/delete-inspiration";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { FITS, STYLES, type Fit, type Style } from "@/modules/garments/constants";
import { imageUrl } from "@/modules/images/paths";
import { garmentsLikeInspiration, getInspiration } from "@/modules/inspirations/service";
import { InspirationTags } from "@/components/profile/inspiration-tags";
import type { InspirationAnalysisResult } from "@/modules/ai/schemas";

export const dynamic = "force-dynamic";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 border-b border-stone py-4 sm:grid-cols-[140px_1fr] sm:gap-6">
      <dt className="label text-ink-muted">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export default async function InspirationPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const i = await getInspiration(db(), actor.id, (await params).id);
  if (!i) notFound();
  const a = i.analysis as InspirationAnalysisResult | null;
  const like = await garmentsLikeInspiration(db(), actor.id, i.id);

  return (
    <>
      <PendingRefresh active={i.analysisStatus === "pending"} />
      <Link href="/discover/inspirations" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Inspirations</Link>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:gap-20">
        <div className="overflow-hidden rounded-sm bg-stone-soft lg:sticky lg:top-8 lg:self-start">
          {/* eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés */}
          <img src={imageUrl(i.imageId, "display")} alt="" width={i.image.width} height={i.image.height} className="h-auto w-full" />
        </div>
        <div>
          <h1 className="display-l mb-8">Ce que j&apos;y vois</h1>
          {i.analysisStatus === "pending" && <p className="text-ink-muted">Analyse en cours…</p>}
          {i.analysisStatus === "failed" && <p className="text-ink-muted">L&apos;analyse automatique n&apos;a pas abouti. L&apos;image reste dans tes inspirations.</p>}
          {a && (
            <>
              <p className="mb-2 text-[13px] text-ink-muted">Description estimée automatiquement ({Math.round(a.confidence * 100)} % de confiance).</p>
              <dl>
                {a.styles.length > 0 && <Row label="Styles">{a.styles.map((s) => STYLES[s as Style]).join(", ")}</Row>}
                <Row label="Silhouette">{a.silhouette}</Row>
                {a.fits.length > 0 && <Row label="Coupes">{a.fits.map((f) => FITS[f as Fit]).join(", ")}</Row>}
                {a.pieces.length > 0 && <Row label="Pièces">{a.pieces.join(" · ")}</Row>}
                {a.layering.length > 0 && <Row label="Superpositions">{a.layering.join(" · ")}</Row>}
                {a.accessories.length > 0 && <Row label="Accessoires">{a.accessories.join(" · ")}</Row>}
                {a.color_names.length > 0 && <Row label="Couleurs">{a.color_names.join(" · ")}</Row>}
              </dl>
            </>
          )}
          {i.analysisStatus !== "pending" && (
            <section className="mt-12">
              <h2 className="display-m mb-2">Corriger ce que j&apos;ai vu</h2>
              <p className="mb-5 text-[14px] text-ink-muted">Ces étiquettes alimentent ton profil de style : retire ce qui est faux, ajoute ce qui manque.</p>
              <InspirationTags id={i.id} tags={i.tags.map((t) => ({ dimension: t.dimension, key: t.key }))} />
            </section>
          )}
          {like.length > 0 && (
            <section className="mt-12">
              <h2 className="display-m mb-5">Dans ton dressing</h2>
              <ul className="grid grid-cols-3 gap-3">
                {like.map((g) => (
                  <li key={g.id}>
                    <Link href={`/wardrobe/${g.id}`} className="block">
                      <span className="relative block aspect-[4/5] overflow-hidden rounded-sm bg-stone-soft">
                        {g.imageId && (
                          // eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés
                          <img src={imageUrl(g.imageId, "thumb")} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-contain p-[8%]" />
                        )}
                      </span>
                      <span className="mt-1 block truncate text-[13px]">{g.title}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <div className="mt-12"><DeleteInspiration id={i.id} /></div>
        </div>
      </div>
    </>
  );
}
