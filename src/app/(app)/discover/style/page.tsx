import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/empty/empty-state";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { COLOR_FAMILY_HEX, type ColorFamily } from "@/modules/garments/constants";
import { QUESTIONS, labelFor } from "@/modules/profile/questionnaire";
import { getStyleProfile } from "@/modules/profile/service";

export const metadata = { title: "Mon style" };
export const dynamic = "force-dynamic";

export default async function StylePage() {
  const actor = await requireActor();
  const { answers, questionnaireCompletedAt } = await getStyleProfile(db(), actor.id);
  const answered = QUESTIONS.filter((q) => {
    const v = answers[q.id];
    return v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0);
  });

  return (
    <>
      <Link href="/discover" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Découvrir</Link>
      <PageHeader
        eyebrow="Découvrir"
        title="Mon style"
        subtitle={questionnaireCompletedAt ? "Tes réponses au questionnaire. Le portrait se précisera avec tes tenues et tes inspirations." : undefined}
        actions={answered.length > 0 && <ButtonLink href="/discover/style/questionnaire?restart=1" variant="quiet">Modifier</ButtonLink>}
      />
      {answered.length === 0 ? (
        <EmptyState title="Dis-moi comment tu t'habilles." text="Une quinzaine de questions, quelques minutes, modifiables à tout moment." action={{ label: "Commencer", href: "/discover/style/questionnaire" }} />
      ) : (
        <>
          {!questionnaireCompletedAt && (
            <p className="mb-8">Questionnaire en cours. <Link href="/discover/style/questionnaire" className="text-olive-deep underline underline-offset-4">Reprendre</Link></p>
          )}
          <dl className="max-w-2xl">
            {answered.map((q) => {
              const v = answers[q.id]!;
              const swatches = q.kind === "multi" && q.display === "swatches";
              return (
                <div key={q.id} className="grid gap-2 border-b border-stone py-5 sm:grid-cols-[220px_1fr] sm:gap-8">
                  <dt className="label text-ink-muted">{q.title}</dt>
                  <dd>
                    {swatches && Array.isArray(v) ? (
                      <ul className="flex flex-wrap gap-2">
                        {v.map((k) => <li key={k} title={labelFor(q, [k])} className="h-7 w-7 rounded-full border border-stone" style={{ background: COLOR_FAMILY_HEX[k as ColorFamily] }} />)}
                      </ul>
                    ) : labelFor(q, v)}
                  </dd>
                </div>
              );
            })}
          </dl>
        </>
      )}
    </>
  );
}
