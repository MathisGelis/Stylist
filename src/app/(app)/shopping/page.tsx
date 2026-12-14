import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { EmptyState } from "@/components/empty/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { SuggestionCard } from "@/components/shopping/suggestion-card";
import { todayIn } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { getInsights, MIN_PIECES_FOR_ADVICE } from "@/modules/shopping/service";
import { briefSentences, gapSentence, scoreWord, whyText } from "@/modules/shopping/text";

export const metadata = { title: "Shopping" };
export const dynamic = "force-dynamic";

export default async function ShoppingPage() {
  const actor = await requireActor();
  const user = await db().user.findUniqueOrThrow({ where: { id: actor.id }, select: { timezone: true } });
  const [insights, wishCount] = await Promise.all([
    getInsights(db(), actor.id, todayIn(user.timezone)),
    db().wishlistItem.count({ where: { userId: actor.id, status: { in: ["idea", "wanted"] } } }),
  ]);
  const brief = insights.enough ? briefSentences(insights) : [];

  return (
    <>
      <PageHeader eyebrow="Shopping" title="À considérer" subtitle="Des idées pensées pour ton dressing réel, pas pour un catalogue." />

      <nav className="mb-12 flex flex-wrap gap-x-10 gap-y-2">
        <Link href="/shopping/evaluate" className="inline-flex items-center gap-2 text-olive-deep underline underline-offset-4">Évaluer une pièce <ArrowRight size={16} strokeWidth={1.25} /></Link>
        <Link href="/shopping/wishlist" className="inline-flex items-center gap-2 text-olive-deep underline underline-offset-4">Mes envies{wishCount > 0 ? ` (${wishCount})` : ""} <ArrowRight size={16} strokeWidth={1.25} /></Link>
      </nav>

      {!insights.enough ? (
        <EmptyState
          title="Les conseils d'achat viendront avec un dressing mieux fourni."
          text={`Il me faut au moins ${MIN_PIECES_FOR_ADVICE} pièces pour juger de ce qui te manque (tu en as ${insights.count}). En attendant, tu peux évaluer une pièce que tu hésites à acheter.`}
          action={{ label: "Ajouter une pièce", href: "/wardrobe/new" }}
        />
      ) : (
        <div className="space-y-20">
          {insights.suggestions.length === 0 ? (
            <p className="max-w-xl text-ink-muted">Ton dressing couvre bien tes occasions habituelles : je n&apos;ai rien de particulier à te suggérer pour l&apos;instant.</p>
          ) : (
            <section>
              <h2 className="display-m mb-2">Ce qui apporterait le plus</h2>
              <p className="mb-6 max-w-xl text-[14px] text-ink-muted">Le score mesure combien de tenues réelles chaque pièce ajouterait à ton dressing actuel. Il ne remplace ni ton goût ni ton budget.</p>
              {insights.suggestions.map((s) => (
                <SuggestionCard
                  key={s.key} keyId={s.key} title={s.title} spec={s.spec} score={s.versatility.score} word={scoreWord(s.versatility.score)}
                  reason={s.forGap ? gapSentence(s.forGap) : null} why={whyText(s.versatility)} examples={s.examples}
                />
              ))}
            </section>
          )}

          {brief.length > 0 && (
            <section>
              <h2 className="display-m mb-5">Ton dressing en bref</h2>
              <ul className="max-w-2xl space-y-3 text-[17px]">{brief.map((b) => <li key={b}>{b}</li>)}</ul>
            </section>
          )}
        </div>
      )}
    </>
  );
}
