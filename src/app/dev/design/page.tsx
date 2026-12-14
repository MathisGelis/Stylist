import { notFound } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { AppShell } from "@/components/layout/app-shell";
import { EmptyState } from "@/components/empty/empty-state";
import { Demo } from "./demo";

export const metadata = { title: "Design" };
export const dynamic = "force-dynamic";

const SWATCHES = [
  ["ivory", "#F5F2EC"], ["paper", "#FBF9F5"], ["stone-soft", "#E8E4DC"], ["stone", "#DAD5CB"],
  ["taupe", "#B7AA98"], ["olive", "#74776B"], ["olive-deep", "#5F6257"], ["ink-muted", "#5C5A54"], ["ink", "#242421"],
] as const;

export default function DesignPage() {
  if (process.env.NODE_ENV === "production" && process.env.ENABLE_DEV_PAGES !== "1") notFound();
  return (
    <AppShell userName="Démo">
      <PageHeader eyebrow="Mardi 15 décembre" title="9 °C, pluie l'après-midi" size="xl" subtitle="Page de référence du design system." />
      <section className="mb-16">
        <h2 className="display-m mb-6">Couleurs</h2>
        <div className="grid grid-cols-3 gap-3 md:grid-cols-9">
          {SWATCHES.map(([name, hex]) => (
            <div key={name}>
              <div className="aspect-[4/5] rounded-sm border border-stone" style={{ background: hex }} />
              <p className="label mt-2">{name}</p>
              <p className="text-sm text-ink-muted">{hex}</p>
            </div>
          ))}
        </div>
      </section>
      <section className="mb-16">
        <h2 className="display-m mb-6">Composants</h2>
        <Demo />
      </section>
      <section>
        <h2 className="display-m">État vide</h2>
        <EmptyState title="Ton dressing commence ici." text="Photographie tes pièces à plat ou sur cintre, fond uni, lumière du jour." action={{ label: "Ajouter une pièce", href: "/wardrobe/new" }} />
      </section>
    </AppShell>
  );
}
