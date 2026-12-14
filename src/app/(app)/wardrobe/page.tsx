import { Plus, Search } from "lucide-react";
import { EmptyState } from "@/components/empty/empty-state";
import { FilterSheet } from "@/components/garment/filter-sheet";
import { GarmentTile } from "@/components/garment/garment-tile";
import { PendingRefresh } from "@/components/garment/pending-refresh";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { ChipLink, ChipRow } from "@/components/ui/chip";
import { db } from "@/lib/db";
import { todayIn } from "@/lib/dates";
import { requireActor } from "@/modules/auth/service";
import {
  AVAILABILITIES, CATEGORIES, COLOR_FAMILIES, OCCASIONS, SEASONS, STYLES,
} from "@/modules/garments/constants";
import { countGarments, countToReview, listGarments, type GarmentFilters, type Scope } from "@/modules/garments/list";
import { getOtherUser } from "@/modules/users/service";

export const metadata = { title: "Dressing" };
export const dynamic = "force-dynamic";

type SP = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;
const entries = (o: Record<string, string>): [string, string][] => Object.entries(o);

export default async function WardrobePage({ searchParams }: { searchParams: Promise<SP> }) {
  const actor = await requireActor();
  const sp = await searchParams;
  const database = db();
  const [me, other] = await Promise.all([
    database.user.findUniqueOrThrow({ where: { id: actor.id }, select: { timezone: true, settings: true } }),
    getOtherUser(database, actor.id),
  ]);

  const scope: Scope = (["mine", "theirs", "wearable"] as const).find((s) => s === one(sp.scope)) ?? "mine";
  const filters: GarmentFilters = {
    scope,
    q: one(sp.q),
    category: one(sp.category),
    color: one(sp.color),
    season: one(sp.season),
    occasion: one(sp.occasion),
    style: one(sp.style),
    availability: one(sp.availability),
    favorite: one(sp.fav) === "1",
    rarelyWorn: one(sp.rarely) === "1",
    toReview: one(sp.review) === "1",
  };
  const settings = (me.settings ?? {}) as { wornThresholdDays?: number };
  const garments = await listGarments(database, filters, {
    actorId: actor.id,
    otherId: other?.id ?? null,
    today: todayIn(me.timezone),
    wornThresholdDays: settings.wornThresholdDays ?? 90,
  });

  const [total, toReview] = await Promise.all([countGarments(database, actor.id), countToReview(database, actor.id)]);
  const hasPending = garments.some((g) => g.status === "draft");

  // Liens : conserve les filtres existants, bascule un paramètre.
  const base = new URLSearchParams(Object.entries(sp).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const link = (patch: Record<string, string | null>) => {
    const p = new URLSearchParams(base);
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) p.delete(k);
      else p.set(k, v);
    }
    return `/wardrobe?${p.toString()}`;
  };
  const toggle = (key: string) => (one(sp[key]) === "1" ? link({ [key]: null }) : link({ [key]: "1" }));

  const activeCount = ["category", "color", "season", "occasion", "style", "availability"].filter((k) => one(sp[k])).length;
  const anyFilter = activeCount > 0 || filters.q || filters.favorite || filters.rarelyWorn || filters.toReview;

  const subtitle =
    scope === "mine"
      ? `${total} pièce${total > 1 ? "s" : ""}${toReview ? `, dont ${toReview} à vérifier` : ""}`
      : scope === "theirs" && other
        ? `Dressing de ${other.name}, en lecture seule`
        : undefined;

  // Regroupement par catégorie, dans l'ordre de la taxonomie.
  const order = Object.keys(CATEGORIES);
  const rank = (k: string) => (order.includes(k) ? order.indexOf(k) : order.length);
  const groups = new Map<string, typeof garments>();
  for (const g of garments) {
    const key = g.category ?? "__none";
    groups.set(key, [...(groups.get(key) ?? []), g]);
  }
  const sections = [...groups.entries()].sort(([a], [b]) => rank(a) - rank(b));

  return (
    <>
      <PendingRefresh active={hasPending} />
      <PageHeader
        eyebrow={scope === "theirs" && other ? other.name : "Mon dressing"}
        title="Dressing"
        subtitle={subtitle}
        actions={scope !== "theirs" && (
          <ButtonLink href="/wardrobe/new" variant="quiet" aria-label="Ajouter une pièce"><Plus size={20} strokeWidth={1.25} /><span className="hidden sm:inline">Ajouter</span></ButtonLink>
        )}
      />

      <ChipRow className="mb-3">
        <ChipLink href={link({ scope: "mine" })} selected={scope === "mine"}>Le mien</ChipLink>
        {other && <ChipLink href={link({ scope: "theirs" })} selected={scope === "theirs"}>Celui de {other.name}</ChipLink>}
        <ChipLink href={link({ scope: "wearable" })} selected={scope === "wearable"}>Ce que je peux porter</ChipLink>
      </ChipRow>

      <form method="get" className="relative mb-4 max-w-md">
        <input type="hidden" name="scope" value={scope} />
        <Search size={18} strokeWidth={1.25} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" />
        <input
          name="q" defaultValue={filters.q} placeholder="Rechercher" aria-label="Rechercher"
          className="h-11 w-full rounded-sm border border-stone bg-paper pl-10 pr-3 text-[15px] placeholder:text-ink-muted"
        />
      </form>

      <ChipRow className="mb-10">
        <FilterSheet
          scope={scope}
          values={{ category: one(sp.category) ?? "", color: one(sp.color) ?? "", season: one(sp.season) ?? "", occasion: one(sp.occasion) ?? "", style: one(sp.style) ?? "", availability: one(sp.availability) ?? "" }}
          options={{ category: entries(CATEGORIES), color: entries(COLOR_FAMILIES), season: entries(SEASONS), occasion: entries(OCCASIONS), style: entries(STYLES), availability: entries(AVAILABILITIES) }}
          activeCount={activeCount}
        />
        <ChipLink href={toggle("fav")} selected={filters.favorite}>Favoris</ChipLink>
        <ChipLink href={toggle("rarely")} selected={filters.rarelyWorn}>Peu portées</ChipLink>
        <ChipLink href={toggle("review")} selected={filters.toReview}>À vérifier</ChipLink>
        {anyFilter && <ChipLink href={`/wardrobe?scope=${scope}`} className="bg-transparent underline underline-offset-4">Effacer</ChipLink>}
      </ChipRow>

      {garments.length === 0 ? (
        anyFilter ? (
          <EmptyState title="Aucune pièce ne correspond." action={{ label: "Effacer les filtres", href: `/wardrobe?scope=${scope}` }} />
        ) : scope === "mine" ? (
          <EmptyState title="Ton dressing commence ici." text="Photographie tes pièces à plat ou sur cintre, fond uni, lumière du jour." action={{ label: "Ajouter des pièces", href: "/wardrobe/new" }} />
        ) : scope === "theirs" ? (
          <EmptyState title={`${other?.name ?? "Cette personne"} n'a pas encore ajouté de pièces.`} />
        ) : (
          <EmptyState title="Rien à porter pour l'instant." text="Les pièces que tu possèdes ou qui sont partagées avec toi apparaîtront ici." />
        )
      ) : (
        <div className="space-y-14">
          {sections.map(([cat, items]) => (
            <section key={cat}>
              <h2 className="display-m mb-5">{cat in CATEGORIES ? CATEGORIES[cat as keyof typeof CATEGORIES] : "À classer"}</h2>
              <ul className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-3 md:gap-x-4 lg:grid-cols-4 lg:gap-x-6 xl:grid-cols-5">
                {items.map((g) => <li key={g.id}><GarmentTile garment={g} /></li>)}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
