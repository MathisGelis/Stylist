import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { LikedPaletteEditor } from "@/components/colors/liked-palette-editor";
import { ResetColors, SeasonPicker } from "@/components/colors/season-picker";
import { EmptyState } from "@/components/empty/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { ButtonLink } from "@/components/ui/button";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { getPalettes } from "@/modules/colors/profile-service";
import { COLOR_FAMILIES, COLOR_FAMILY_HEX, type ColorFamily } from "@/modules/garments/constants";

export const metadata = { title: "Couleurs" };
export const dynamic = "force-dynamic";

const CONF: Record<string, string> = { low: "faible", medium: "moyenne", high: "élevée", manual: "choisie par toi" };

function Dots({ families }: { families: ColorFamily[] }) {
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-3">
      {families.map((f) => (
        <li key={f} className="flex items-center gap-2">
          <span className="h-6 w-6 rounded-full border border-stone" style={{ background: COLOR_FAMILY_HEX[f] }} />
          <span className="text-[15px]">{COLOR_FAMILIES[f]}</span>
        </li>
      ))}
    </ul>
  );
}

export default async function ColorsPage() {
  const actor = await requireActor();
  const p = await getPalettes(db(), actor.id);
  const { allies, awayFromFace, explore } = p.comparison;

  return (
    <>
      <Link href="/discover" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Découvrir</Link>
      <PageHeader eyebrow="Découvrir" title="Couleurs" subtitle="Deux regards distincts : ce qui te flatte, et ce que tu aimes porter." />

      <div className="space-y-20">
        <section>
          <h2 className="label mb-6 font-sans text-ink-muted">Ce qui te flatte</h2>
          {!p.season ? (
            <EmptyState title="Découvre les couleurs qui s'accordent à ton teint." text="Deux minutes, sans engagement. Tu peux aussi choisir directement ta famille de couleurs." action={{ label: "Commencer l'analyse", href: "/discover/colors/analysis" }} />
          ) : (
            <div>
              <h3 className="display-l">{p.season.label}</h3>
              <p className="mt-2 text-ink-muted">{p.season.tagline}</p>
              <p className="mt-4 max-w-xl">
                Confiance : <strong className="font-medium">{CONF[p.confidence ?? "low"]}</strong>.{" "}
                {p.confidence === "manual" ? "Ce choix prime sur toute analyse." : "Un résultat indicatif, qui se corrige à la main."}
              </p>
              {p.photoFlags.length > 0 && <ul className="mt-3 space-y-1 text-[14px] text-danger">{p.photoFlags.map((f) => <li key={f}>{f}</li>)}</ul>}

              <ul className="mt-8 grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-4 md:grid-cols-6">
                {p.recommended.map((s) => (
                  <li key={s.hex + s.name}>
                    <span className="block aspect-[4/3] rounded-sm border border-stone" style={{ background: s.hex }} />
                    <span className="mt-1 block truncate text-[13px] text-ink-muted">{s.name || COLOR_FAMILIES[s.family]}</span>
                  </li>
                ))}
              </ul>

              <ul className="mt-8 max-w-xl space-y-2 text-[14px] text-ink-muted">
                {p.limits.map((l) => <li key={l}>{l}</li>)}
              </ul>

              <div className="mt-8 flex flex-wrap items-center gap-x-6">
                <ButtonLink href="/discover/colors/analysis?restart=1" variant="quiet">Refaire l&apos;analyse</ButtonLink>
                {!p.profile.photoImageId && <ButtonLink href="/discover/colors/analysis?photo=1" variant="link">Ajouter une photo</ButtonLink>}
                <SeasonPicker current={p.season.key} />
                <ResetColors />
              </div>
            </div>
          )}
        </section>

        <section>
          <h2 className="label mb-6 font-sans text-ink-muted">Ce que tu aimes</h2>
          <p className="mb-6 max-w-xl text-ink-muted">Déduit de ton questionnaire, de tes tenues aimées ou portées et de tes inspirations. Touche une couleur pour l&apos;ajouter ou la retirer.</p>
          <LikedPaletteEditor liked={p.liked} />
        </section>

        {p.season && (
          <section>
            <h2 className="label mb-6 font-sans text-ink-muted">Les deux ensemble</h2>
            <div className="grid gap-12 md:grid-cols-3">
              <div>
                <h3 className="display-m mb-4">Tes alliées</h3>
                {allies.length > 0 ? <Dots families={allies} /> : <p className="text-ink-muted">Aucune couleur aimée ne figure encore dans ta palette.</p>}
                <p className="mt-3 text-[13px] text-ink-muted">Aimées et recommandées : à porter près du visage.</p>
              </div>
              <div>
                <h3 className="display-m mb-4">Loin du visage</h3>
                {awayFromFace.length > 0 ? <Dots families={awayFromFace} /> : <p className="text-ink-muted">Rien à signaler.</p>}
                <p className="mt-3 text-[13px] text-ink-muted">Aimées, mais hors palette : plutôt en bas, en chaussures ou en accessoires.</p>
              </div>
              <div>
                <h3 className="display-m mb-4">À explorer</h3>
                {explore.length > 0 ? (
                  <ul className="space-y-3">
                    {explore.slice(0, 5).map((e) => (
                      <li key={e.family} className="flex items-center gap-2">
                        <span className="h-6 w-6 rounded-full border border-stone" style={{ background: COLOR_FAMILY_HEX[e.family] }} />
                        <span className="text-[15px]">{COLOR_FAMILIES[e.family]}</span>
                        <span className="text-[13px] text-ink-muted">{e.inWardrobe === 0 ? "aucune pièce" : `${e.inWardrobe} pièce${e.inWardrobe > 1 ? "s" : ""}`}</span>
                      </li>
                    ))}
                  </ul>
                ) : <p className="text-ink-muted">Tu portes déjà tout ce qui te flatte.</p>}
                <p className="mt-3 text-[13px] text-ink-muted">Recommandées, mais absentes de tes goûts : une piste, pas une obligation.</p>
              </div>
            </div>
          </section>
        )}
      </div>
    </>
  );
}
