import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { EmptyState } from "@/components/empty/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { listWishlist } from "@/modules/shopping/service";
import { imageUrl } from "@/modules/images/paths";

export const metadata = { title: "Mes envies" };
export const dynamic = "force-dynamic";

const GROUPS: [string, string][] = [["wanted", "Envies"], ["idea", "Idées"], ["bought", "Achetées"], ["dropped", "Abandonnées"]];

export default async function WishlistPage() {
  const actor = await requireActor();
  const items = await listWishlist(db(), actor.id);
  return (
    <>
      <Link href="/shopping" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Shopping</Link>
      <PageHeader eyebrow="Shopping" title="Mes envies" />
      {items.length === 0 ? (
        <EmptyState title="Rien dans tes envies pour l'instant." text="Ajoute une suggestion, ou évalue une pièce qui te tente." action={{ label: "Évaluer une pièce", href: "/shopping/evaluate" }} />
      ) : (
        <div className="space-y-14">
          {GROUPS.map(([status, label]) => {
            const list = items.filter((i) => i.status === status);
            if (list.length === 0) return null;
            return (
              <section key={status}>
                <h2 className="display-m mb-4">{label}</h2>
                <ul className="divide-y divide-stone border-y border-stone">
                  {list.map((i) => {
                    const score = (i.versatility as { score?: number } | null)?.score;
                    return (
                      <li key={i.id}>
                        <Link href={`/shopping/wishlist/${i.id}`} className="flex items-center gap-5 py-4">
                          <span className="relative block aspect-[4/5] w-12 shrink-0 overflow-hidden rounded-sm bg-stone-soft">
                            {i.imageId && (
                              // eslint-disable-next-line @next/next/no-img-element -- dérivés déjà générés
                              <img src={imageUrl(i.imageId, "thumb")} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-contain p-[8%]" />
                            )}
                          </span>
                          <span className="min-w-0 flex-1"><span className="block truncate text-[17px]">{i.title}</span></span>
                          {score !== undefined && <span className="label text-ink-muted">{score} / 100</span>}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
