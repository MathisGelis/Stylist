import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { EmptyState } from "@/components/empty/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { LearnedList } from "@/components/profile/learned-list";
import { ButtonLink } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { COLOR_FAMILY_HEX, type ColorFamily } from "@/modules/garments/constants";
import { describeLearned } from "@/modules/profile/derive";
import { portraitOf } from "@/modules/profile/portrait";
import { QUESTIONS, labelFor } from "@/modules/profile/questionnaire";
import { getStyleProfile } from "@/modules/profile/service";
import { getLearning } from "@/modules/profile/signals";
import { MIN_SAMPLES, describeUsage } from "@/modules/profile/usage";
import { getUsageLearning } from "@/modules/profile/usage-service";
import { UsageToggle } from "@/components/profile/usage-toggle";

export const metadata = { title: "Mon style" };
export const dynamic = "force-dynamic";

const Swatch = ({ family, size = 28 }: { family: ColorFamily; size?: number }) => (
  <span className="inline-block rounded-full border border-stone" style={{ background: COLOR_FAMILY_HEX[family], width: size, height: size }} />
);

export default async function StylePage() {
  const actor = await requireActor();
  const [style, { derived, ignored }, usage] = await Promise.all([getStyleProfile(db(), actor.id), getLearning(db(), actor.id), getUsageLearning(db(), actor.id)]);
  const usageLines = describeUsage(usage.result);
  const { answers, questionnaireCompletedAt } = style;
  const answered = QUESTIONS.filter((q) => {
    const v = answers[q.id];
    return v !== undefined && v !== "" && !(Array.isArray(v) && v.length === 0);
  });
  const portrait = portraitOf(derived, answers);
  const learned = derived.recent.map((l) => ({ dimension: l.dimension, key: l.key, text: describeLearned(l) }));
  const ignoredItems = [...ignored].map((id) => {
    const [dimension, ...rest] = id.split(":");
    const key = rest.join(":");
    return { id, text: describeLearned({ dimension: dimension!, key, direction: "up", strength: 1 }) };
  });

  return (
    <>
      <Link href="/discover" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Découvrir</Link>
      <PageHeader
        eyebrow="Découvrir"
        title="Mon style"
        actions={answered.length > 0 && <ButtonLink href="/discover/style/questionnaire?restart=1" variant="quiet">Modifier mes réponses</ButtonLink>}
      />

      {answered.length === 0 && !portrait ? (
        <EmptyState title="Dis-moi comment tu t'habilles." text="Une quinzaine de questions, quelques minutes, modifiables à tout moment." action={{ label: "Commencer", href: "/discover/style/questionnaire" }} />
      ) : (
        <div className="space-y-16">
          {!questionnaireCompletedAt && <p>{answered.length === 0 ? "Tu n'as pas encore répondu au questionnaire." : "Questionnaire en cours."} <Link href="/discover/style/questionnaire" className="text-olive-deep underline underline-offset-4">{answered.length === 0 ? "Commencer" : "Reprendre"}</Link></p>}

          {portrait && (
            <section className="max-w-2xl">
              <p className="display-m leading-snug">{portrait.text}</p>
              <p className="mt-4 text-[13px] text-ink-muted">Construit à partir de tes réponses, de tes tenues aimées ou portées et de tes inspirations. Il évolue avec toi.</p>
            </section>
          )}

          {portrait && (portrait.styles.length > 0 || portrait.pairs.length > 0 || portrait.colors.length > 0) && (
            <section className="grid gap-10 md:grid-cols-3">
              {portrait.styles.length > 0 && (
                <div>
                  <h2 className="label mb-3 font-sans text-ink-muted">Styles dominants</h2>
                  <p className="text-[17px]">{portrait.styles.map((s) => s.label).join(" · ")}</p>
                </div>
              )}
              {portrait.colors.length > 0 && (
                <div>
                  <h2 className="label mb-3 font-sans text-ink-muted">Couleurs préférées</h2>
                  <ul className="flex flex-wrap gap-2">{portrait.colors.map((c) => <li key={c.family} title={c.label}><Swatch family={c.family} size={32} /></li>)}</ul>
                </div>
              )}
              {portrait.pairs.length > 0 && (
                <div>
                  <h2 className="label mb-3 font-sans text-ink-muted">Associations</h2>
                  <ul className="space-y-2">
                    {portrait.pairs.map((p) => (
                      <li key={p.label} className="flex items-center gap-3">
                        <span className="flex"><Swatch family={p.a} size={24} /><span className="-ml-2"><Swatch family={p.b} size={24} /></span></span>
                        <span className="text-[15px]">{p.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          <section>
            <h2 className="display-m mb-4">Ce que j&apos;ai appris récemment</h2>
            <LearnedList items={learned} ignored={ignoredItems} />
          </section>

          <section>
            <h2 className="display-m mb-4">Ce qui marche pour toi</h2>
            {usage.result.active ? (
              <>
                {usageLines.length > 0 ? (
                  <ul className="max-w-2xl space-y-2 text-[17px]">{usageLines.map((l) => <li key={l}>{l}</li>)}</ul>
                ) : (
                  <p className="max-w-2xl text-ink-muted">Rien de marqué pour l&apos;instant : tes choix ne dépendent pas d&apos;un critère en particulier.</p>
                )}
                <p className="mt-4 max-w-2xl text-[13px] text-ink-muted">
                  Calculé sur {usage.result.n} tenues aimées, portées ou écartées. Les suggestions en tiennent compte par de petits ajustements (30 % au plus), que tu peux désactiver.
                </p>
                <UsageToggle initial={usage.enabled} />
              </>
            ) : (
              <p className="max-w-2xl text-ink-muted">
                Pas encore assez de matière : il me faut au moins {MIN_SAMPLES} tenues aimées, portées ou écartées, dont des deux sortes (tu en as {usage.result.n}). Continue de noter tes tenues du jour.
              </p>
            )}
          </section>

          {answered.length > 0 && <section>
            <details>
              <summary className="display-m cursor-pointer list-none">Mes réponses au questionnaire</summary>
              <dl className="mt-6 max-w-2xl">
                {answered.map((q) => {
                  const v = answers[q.id]!;
                  const swatches = q.kind === "multi" && q.display === "swatches";
                  return (
                    <div key={q.id} className="grid gap-2 border-b border-stone py-4 sm:grid-cols-[220px_1fr] sm:gap-8">
                      <dt className="label text-ink-muted">{q.title}</dt>
                      <dd>
                        {swatches && Array.isArray(v) ? (
                          <ul className="flex flex-wrap gap-2">{v.map((k) => <li key={k} title={labelFor(q, [k])}><Swatch family={k as ColorFamily} size={24} /></li>)}</ul>
                        ) : labelFor(q, v)}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </details>
          </section>}
        </div>
      )}
    </>
  );
}
