import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/empty/empty-state";

export default function Home() {
  return (
    <>
      <PageHeader eyebrow="Aujourd'hui" title="Bonjour." size="xl" />
      <EmptyState
        title="Ton dressing commence ici."
        text="Ajoute quelques pièces : les tenues du jour viendront ensuite."
        action={{ label: "Ajouter une pièce", href: "/wardrobe/new" }}
      />
    </>
  );
}
