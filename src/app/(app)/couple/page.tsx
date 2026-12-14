import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { DuoDeck } from "@/components/couple/duo-deck";
import { EmptyState } from "@/components/empty/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ChipLink, ChipRow } from "@/components/ui/chip";
import { addDays, formatDayLabel, todayIn } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { getDuos } from "@/modules/couple/service";
import { OCCASIONS } from "@/modules/garments/constants";
import { defaultOccasion, isOccasion, QUICK_OCCASIONS } from "@/modules/outfits/occasions";
import { resolveWeather } from "@/modules/outfits/weather";
import { getStyleProfile } from "@/modules/profile/service";

export const metadata = { title: "Tenue à deux" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const DAYS = ["Aujourd'hui", "Demain", "Après-demain"];
const MISSING: Record<string, string> = { shoes: "des chaussures disponibles", top_bottom: "un haut et un bas (ou une robe) disponibles", none: "des pièces compatibles avec cette occasion" };

export default async function CouplePage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requireActor();
  const sp = await searchParams;
  const user = await db().user.findUniqueOrThrow({ where: { id: actor.id }, select: { timezone: true } });
  const today = todayIn(user.timezone);
  const offset = Math.min(2, Math.max(0, Number(one(sp.day)) || 0));
  const date = addDays(today, offset);
  const { answers } = await getStyleProfile(db(), actor.id);
  const requested = one(sp.occasion);
  const occasion = isOccasion(requested) ? requested : isOccasion("dinner") && !requested ? "dinner" : defaultOccasion(date, answers);

  const weather = await resolveWeather(db(), actor.id, date);
  const result = await getDuos(db(), actor.id, { date, occasion, weather });

  const link = (patch: { day?: number; occasion?: string }) => {
    const p = new URLSearchParams();
    const d = patch.day ?? offset;
    if (d > 0) p.set("day", String(d));
    p.set("occasion", patch.occasion ?? occasion);
    return `/couple?${p.toString()}`;
  };

  return (
    <>
      <Link href="/" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Aujourd&apos;hui</Link>
      <PageHeader
        eyebrow={formatDayLabel(date)}
        title="Tenue à deux"
        subtitle={weather?.summary ? `${weather.summary.charAt(0).toUpperCase()}${weather.summary.slice(1)}. Deux tenues qui s'accordent, sans se ressembler.` : "Deux tenues qui s'accordent, sans se ressembler."}
        size="xl"
        className="mb-6 md:mb-8"
      />

      <div className="mb-3 flex gap-5">
        {DAYS.map((label, d) => (
          <Link key={label} href={link({ day: d })} aria-current={d === offset ? "true" : undefined}
            className={d === offset ? "label border-b border-ink pb-1 text-ink" : "label pb-1 text-ink-muted hover:text-ink"}>{label}</Link>
        ))}
      </div>
      <ChipRow className="mb-12">
        {QUICK_OCCASIONS.map((o) => <ChipLink key={o} href={link({ occasion: o })} selected={o === occasion} scroll={false}>{OCCASIONS[o]}</ChipLink>)}
      </ChipRow>

      {result.state === "no_partner" ? (
        <EmptyState title="Il faut deux profils." text="La tenue à deux compose une tenue pour chacun. Crée le second profil avec la commande indiquée dans le guide d'installation." />
      ) : result.state === "empty" ? (
        <EmptyState
          title="Il faut quelques pièces de chacun."
          text={[
            result.missingMe.length ? `Il te manque ${result.missingMe.map((m) => MISSING[m] ?? MISSING.none).join(" et ")}.` : null,
            result.missingPartner.length ? `Il manque à ${result.partnerName} ${result.missingPartner.map((m) => MISSING[m] ?? MISSING.none).join(" et ")}.` : null,
          ].filter(Boolean).join(" ") || "Aucun duo ne convient à cette occasion avec les pièces disponibles."}
          action={{ label: "Voir mon dressing", href: "/wardrobe" }}
        />
      ) : (
        <DuoDeck pairings={result.pairings} date={date} occasion={occasion} canWear={offset === 0} exhausted={result.exhausted} />
      )}
    </>
  );
}
