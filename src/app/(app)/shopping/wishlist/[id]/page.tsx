import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { PendingRefresh } from "@/components/garment/pending-refresh";
import { ExampleStrip } from "@/components/shopping/example-strip";
import { SpecForm } from "@/components/shopping/spec-form";
import { WishActions } from "@/components/shopping/wish-actions";
import { todayIn } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { imageUrl } from "@/modules/images/paths";
import { evaluateWishlistItem, getWishlistItem, specOfItem } from "@/modules/shopping/service";
import { scoreWord, whyText } from "@/modules/shopping/text";

export const dynamic = "force-dynamic";

export default async function WishlistItemPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const { id } = await params;
  const item = await getWishlistItem(db(), actor.id, id);
  if (!item) notFound();
  const user = await db().user.findUniqueOrThrow({ where: { id: actor.id }, select: { timezone: true } });
  const spec = specOfItem(item);
  const pending = item.analysisStatus === "pending";
  const evaluation = spec && !pending && item.status !== "bought" ? await evaluateWishlistItem(db(), actor.id, id, todayIn(user.timezone)) : null;
  const v = evaluation?.versatility;
  const attrs = (item.attributes ?? null) as { materialEstimate?: string | null } | null;

  return (
    <>
      <PendingRefresh active={pending} />
      <Link href="/shopping/wishlist" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Mes envies</Link>
      <div className="grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-20">
        {item.imageId && (
          <div className="lg:sticky lg:top-8 lg:self-start">
            <div className="relative aspect-[4/5] overflow-hidden rounded-sm bg-stone-soft">
              {/* eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés */}
              <img src={imageUrl(item.imageId, "display")} alt="" className="absolute inset-0 h-full w-full object-contain p-[6%]" />
            </div>
          </div>
        )}
        <div className={item.imageId ? "" : "lg:col-span-2 max-w-3xl"}>
          <p className="label mb-3 text-ink-muted">{item.origin === "evaluation" ? "Évaluation" : "Envie"}</p>
          <h1 className="display-l mb-8">{item.title}</h1>

          {pending && <p className="mb-8 text-ink-muted">Analyse de la photo en cours… Tu peux déjà corriger la description ci-dessous.</p>}
          {item.analysisStatus === "failed" && <p className="mb-8 text-ink-muted">L&apos;analyse automatique n&apos;a pas abouti : décris la pièce toi-même.</p>}
          {item.analysisStatus === "done" && <p className="mb-8 text-[14px] text-ink-muted">Description estimée automatiquement{attrs?.materialEstimate ? ` (matière possible : ${attrs.materialEstimate.replace(/\?*$/, "")} ?, à vérifier sur l'étiquette)` : ""}. Corrige-la si besoin : le score se met à jour.</p>}

          {v && (
            <section className="mb-12">
              <p className="flex items-baseline gap-3"><span className="display-xl">{v.score}</span><span className="label text-ink-muted">sur 100 · {scoreWord(v.score)}</span></p>
              <p className="mt-3 max-w-xl text-ink-muted">{whyText(v)}</p>
              {evaluation!.duplicates.length > 0 && (
                <div className="mt-6 max-w-xl border-l-2 border-olive pl-4">
                  <p>Tu possèdes déjà {evaluation!.duplicates.length > 1 ? "des pièces très proches" : "une pièce très proche"} :</p>
                  <ul className="mt-2 space-y-1">{evaluation!.duplicates.map((d) => <li key={d.id}><Link href={`/wardrobe/${d.id}`} className="text-olive-deep underline underline-offset-4">{d.title}</Link>{d.wearCount === 0 ? " (jamais portée)" : ` (portée ${d.wearCount} fois)`}</li>)}</ul>
                </div>
              )}
              {evaluation!.examples.length > 0 ? (
                <div className="mt-8">
                  <h2 className="label mb-4 font-sans text-ink-muted">Tenues que cette pièce permettrait</h2>
                  <ul className="grid gap-6 sm:grid-cols-2">{evaluation!.examples.map((e, i) => <li key={i}><ExampleStrip example={e} /></li>)}</ul>
                </div>
              ) : (
                <p className="mt-6 text-ink-muted">Avec tes pièces actuelles, elle ne donnerait pas de nouvelle tenue complète : il manque sans doute autre chose pour l&apos;accompagner.</p>
              )}
            </section>
          )}
          {!v && !pending && !spec && item.status !== "bought" && <p className="mb-8 text-ink-muted">Complète la description (type et couleur) pour obtenir le score.</p>}

          {item.status !== "bought" && (
            <section className="mb-12">
              <h2 className="display-m mb-5">Description</h2>
              <SpecForm key={`${item.category}${item.subcategory}${item.colorFamily}${item.formality}`} mode="edit" itemId={item.id} initial={{ category: item.category, subcategory: item.subcategory, colorFamily: item.colorFamily, formality: item.formality }} submitLabel="Mettre à jour" />
            </section>
          )}

          <WishActions id={item.id} status={item.status} canBuy={!!spec} />
        </div>
      </div>
    </>
  );
}
