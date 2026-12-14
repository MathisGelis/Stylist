import { EmptyState } from "@/components/empty/empty-state";
import { PageHeader } from "@/components/layout/page-header";

export const metadata = { title: "Shopping" };

export default function ShoppingPage() {
  return (
    <>
      <PageHeader eyebrow="Shopping" title="À considérer" />
      <EmptyState
        title="Les conseils d'achat arrivent bientôt."
        text="Ils seront pertinents quand ton dressing sera bien représenté. Continue d'ajouter tes pièces."
        action={{ label: "Ajouter une pièce", href: "/wardrobe/new" }}
      />
    </>
  );
}
