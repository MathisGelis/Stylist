import Link from "next/link";
import { EmptyState } from "@/components/empty/empty-state";
import { OutfitDeck } from "@/components/outfit/outfit-deck";
import { PageHeader } from "@/components/layout/page-header";
import { ChipLink, ChipRow } from "@/components/ui/chip";
import { addDays, formatDayLabel, todayIn } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { OCCASIONS } from "@/modules/garments/constants";
import { defaultOccasion, isOccasion, QUICK_OCCASIONS } from "@/modules/outfits/occasions";
import { getSuggestions } from "@/modules/outfits/service";
import { incomingPairings } from "@/modules/couple/service";
import { resolveWeather } from "@/modules/outfits/weather";
import { getStyleProfile } from "@/modules/profile/service";
import { OCCASION_RULES } from "@/modules/styling";

export const metadata = { title: "Aujourd'hui" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const DAYS = ["Aujourd'hui", "Demain", "Après-demain"];

const MISSING_TEXT = { top_bottom: "un haut et un bas (ou une robe)", shoes: "des chaussures" } as const;

export default async function HomePage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requireActor();
  const sp = await searchParams;
  const database = db();

  const user = await database.user.findUniqueOrThrow({ where: { id: actor.id }, select: { timezone: true, locationName: true, latitude: true } });
  const today = todayIn(user.timezone);
  const offset = Math.min(2, Math.max(0, Number(one(sp.day)) || 0));
  const date = addDays(today, offset);

  const style = await getStyleProfile(database, actor.id);
  const requested = one(sp.occasion);
  const occasion = isOccasion(requested) ? requested : defaultOccasion(date, style.answers);

  const weather = await resolveWeather(database, actor.id, date);
  const result = await getSuggestions(database, actor.id, { date, occasion, weather });
  const incoming = offset === 0 ? await incomingPairings(database, actor.id, date) : [];

  const link = (patch: { day?: number; occasion?: string }) => {
    const p = new URLSearchParams();
    const d = patch.day ?? offset;
    if (d > 0) p.set("day", String(d));
    const o = patch.occasion ?? (isOccasion(requested) ? requested : undefined);
    if (o) p.set("occasion", o);
    const q = p.toString();
    return q ? `/?${q}` : "/";
  };

  const title = weather?.summary
    ? weather.summary.charAt(0).toUpperCase() + weather.summary.slice(1)
    : user.latitude == null ? "Bonjour." : "Météo indisponible";

  return (
    <>
      <PageHeader eyebrow={formatDayLabel(date)} title={title} size="xl" className="mb-6 md:mb-8" />

      {!weather && (
        <p className="mb-8 max-w-xl text-ink-muted">
          {user.latitude == null ? (
            <>Choisis ta ville dans <Link href="/profile" className="text-olive-deep underline underline-offset-4">ton profil</Link> pour tenir compte de la météo.</>
          ) : (
            "Tenues proposées sans tenir compte de la météo."
          )}
        </p>
      )}

      {incoming.length > 0 && (
        <Link href={`/couple/${incoming[0]!.id}`} className="mb-8 flex max-w-xl items-center justify-between gap-4 border-y border-stone py-4 hover:text-olive-deep">
          <span><span className="label block text-ink-muted">Pour toi</span>{incoming[0]!.fromName} t&apos;a proposé {incoming.length > 1 ? `${incoming.length} duos` : "un duo"} pour aujourd&apos;hui.</span>
          <span className="label underline underline-offset-4">Voir</span>
        </Link>
      )}

      <div className="mb-3 flex gap-5">
        {DAYS.map((label, d) => (
          <Link key={label} href={link({ day: d })} aria-current={d === offset ? "true" : undefined}
            className={d === offset ? "label border-b border-ink pb-1 text-ink" : "label pb-1 text-ink-muted hover:text-ink"}>{label}</Link>
        ))}
      </div>
      <ChipRow className="mb-10">
        {QUICK_OCCASIONS.map((o) => (
          <ChipLink key={o} href={link({ occasion: o })} selected={o === occasion} scroll={false}>{OCCASIONS[o]}</ChipLink>
        ))}
      </ChipRow>

      {result.empty ? (
        <EmptyState title="Ton dressing commence ici." text="Ajoute quelques pièces : les tenues du jour viendront ensuite." action={{ label: "Ajouter une pièce", href: "/wardrobe/new" }} />
      ) : result.outfits.length === 0 && result.missing.length > 0 ? (
        <EmptyState
          title="Il me manque quelques pièces."
          text={`Pour composer une tenue, il me faut au moins ${result.missing.map((m) => MISSING_TEXT[m]).join(" et ")} disponible${result.missing.length > 1 || result.missing[0] === "top_bottom" ? "s" : ""}.`}
          action={{ label: "Ajouter une pièce", href: "/wardrobe/new" }}
        />
      ) : result.outfits.length === 0 ? (
        <EmptyState title="Rien ne convient à ce contexte." text={`${OCCASION_RULES[occasion].hint} Essaie une autre occasion, ou vérifie que tes pièces sont disponibles.`} />
      ) : (
        <OutfitDeck outfits={result.outfits} date={date} occasion={occasion} canWear={offset === 0} exhausted={result.exhausted} />
      )}

      {!result.empty && (
        <nav className="mt-16 flex flex-wrap gap-x-8 gap-y-2 border-t border-stone pt-6">
          <Link href={`/couple?${new URLSearchParams({ ...(offset > 0 ? { day: String(offset) } : {}), occasion }).toString()}`} className="text-olive-deep underline underline-offset-4">Tenue à deux</Link>
          <Link href="/outfits/compose" className="text-olive-deep underline underline-offset-4">Composer moi-même</Link>
          <Link href="/outfits/journal" className="text-olive-deep underline underline-offset-4">Journal</Link>
        </nav>
      )}
    </>
  );
}
