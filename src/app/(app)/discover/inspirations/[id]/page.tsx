import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PendingRefresh } from "@/components/garment/pending-refresh";
import { DeleteInspiration } from "@/components/profile/delete-inspiration";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { FITS, STYLES, type Fit, type Style } from "@/modules/garments/constants";
import { imageUrl } from "@/modules/images/paths";
import { getInspiration } from "@/modules/inspirations/service";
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
          <div className="mt-8"><DeleteInspiration id={i.id} /></div>
        </div>
      </div>
    </>
  );
}
