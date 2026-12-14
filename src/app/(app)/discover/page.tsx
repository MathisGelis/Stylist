import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { getStyleProfile } from "@/modules/profile/service";
import { SEASON_BY_KEY, isSeasonKey } from "@/modules/colors/seasons";

export const metadata = { title: "Découvrir" };
export const dynamic = "force-dynamic";

export default async function DiscoverPage() {
  const actor = await requireActor();
  const [profile, inspirations, color] = await Promise.all([
    getStyleProfile(db(), actor.id),
    db().inspiration.count({ where: { userId: actor.id } }),
    db().colorProfile.findUnique({ where: { userId: actor.id }, select: { season: true } }),
  ]);
  const colorSeason = color?.season && isSeasonKey(color.season) ? SEASON_BY_KEY[color.season].label : null;
  const sections = [
    {
      href: "/discover/style",
      title: "Mon style",
      text: profile.questionnaireCompletedAt ? "Revoir ou modifier tes réponses." : "Un questionnaire d'une quinzaine de questions pour commencer.",
    },
    {
      href: "/discover/inspirations",
      title: "Inspirations",
      text: inspirations > 0 ? `${inspirations} image${inspirations > 1 ? "s" : ""} rassemblée${inspirations > 1 ? "s" : ""}.` : "Rassemble les silhouettes qui te parlent.",
    },
  ];
  return (
    <>
      <PageHeader eyebrow="Découvrir" title="Ton style" />
      <ul className="max-w-2xl">
        {sections.map((s) => (
          <li key={s.href} className="border-t border-stone last:border-b">
            <Link href={s.href} className="group flex items-center justify-between gap-6 py-8">
              <span>
                <span className="display-m block">{s.title}</span>
                <span className="mt-1 block text-ink-muted">{s.text}</span>
              </span>
              <ArrowRight size={22} strokeWidth={1.25} className="shrink-0 transition-transform duration-150 group-hover:translate-x-1" />
            </Link>
          </li>
        ))}
        <li className="border-b border-stone">
          <Link href="/discover/colors" className="group flex items-center justify-between gap-6 py-8">
            <span>
              <span className="display-m block">Couleurs</span>
              <span className="mt-1 block text-ink-muted">{colorSeason ? `${colorSeason} · palettes et comparaison.` : "Colorimétrie indicative et palettes."}</span>
            </span>
            <ArrowRight size={22} strokeWidth={1.25} className="shrink-0 transition-transform duration-150 group-hover:translate-x-1" />
          </Link>
        </li>
      </ul>
    </>
  );
}
