import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { EmptyState } from "@/components/empty/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { OutfitBoard } from "@/components/outfit/outfit-board";
import { ChipLink, ChipRow } from "@/components/ui/chip";
import { formatDayLabel, todayIn, weekStart } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { OCCASIONS, type Occasion } from "@/modules/garments/constants";
import { listJournal, monthSummary, type JournalFilter } from "@/modules/outfits/service";

export const metadata = { title: "Journal" };
export const dynamic = "force-dynamic";

const FILTERS: [JournalFilter, string][] = [["worn", "Portées"], ["liked", "Aimées"], ["saved", "Enregistrées"], ["dismissed", "Écartées"], ["all", "Toutes"]];
const STATUS: Record<string, string> = { worn: "Portée", saved: "Enregistrée", dismissed: "Écartée", proposed: "Proposée" };
const EMPTY: Record<JournalFilter, string> = {
  worn: "Ton journal se remplira au fil des jours.", liked: "Les tenues que tu aimes apparaîtront ici.",
  saved: "Enregistre les tenues que tu veux retrouver.", dismissed: "Aucune tenue écartée.", all: "Rien pour l'instant.",
};

export default async function JournalPage({ searchParams }: { searchParams: Promise<{ f?: string }> }) {
  const actor = await requireActor();
  const { f } = await searchParams;
  const filter = (FILTERS.find(([k]) => k === f)?.[0] ?? "worn") as JournalFilter;
  const user = await db().user.findUniqueOrThrow({ where: { id: actor.id }, select: { timezone: true } });
  const today = todayIn(user.timezone);
  const outfits = await listJournal(db(), actor.id, filter, today);

  const weeks = new Map<string, typeof outfits>();
  for (const o of outfits) weeks.set(weekStart(o.forDate), [...(weeks.get(weekStart(o.forDate)) ?? []), o]);

  const months = [...new Set(outfits.map((o) => o.forDate.slice(0, 7)))].slice(0, 3);
  const summaries = new Map<string, string>();
  if (filter === "worn") for (const m of months) { const s = await monthSummary(db(), actor.id, m); if (s) summaries.set(m, s); }

  return (
    <>
      <Link href="/" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Aujourd&apos;hui</Link>
      <PageHeader eyebrow="Tenues" title="Journal" />
      <ChipRow className="mb-10">
        {FILTERS.map(([k, l]) => <ChipLink key={k} href={`/outfits/journal?f=${k}`} selected={filter === k}>{l}</ChipLink>)}
      </ChipRow>

      {outfits.length === 0 ? (
        <EmptyState title={EMPTY[filter]} />
      ) : (
        <div className="space-y-12">
          {[...weeks.entries()].map(([week, list]) => {
            const first = list[0]!.forDate.slice(0, 7);
            const summary = summaries.get(first);
            if (summary) summaries.delete(first);
            return (
              <section key={week}>
                {summary && <p className="display-m mb-8 max-w-xl">{summary}</p>}
                <h2 className="label mb-4 font-sans text-ink-muted">Semaine du {formatDayLabel(week).toLowerCase()}</h2>
                <ul className="divide-y divide-stone border-y border-stone">
                  {list.map((o) => (
                    <li key={o.id}>
                      <Link href={`/outfits/${o.id}`} data-testid="journal-entry" className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:gap-8">
                        <OutfitBoard items={o.items} compact />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[17px]">{o.title}</span>
                          <span className="label mt-1 block text-ink-muted">
                            {formatDayLabel(o.forDate)} · {OCCASIONS[o.occasion as Occasion] ?? o.occasion}
                          </span>
                        </span>
                        <span className="label text-ink-muted">{o.rating === 1 ? "Aimée · " : ""}{STATUS[o.status] ?? o.status}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
