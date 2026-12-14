import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { EvaluatePhoto } from "@/components/shopping/evaluate-photo";
import { SpecForm } from "@/components/shopping/spec-form";
import { requireActor } from "@/modules/auth/service";

export const metadata = { title: "Évaluer une pièce" };

export default async function EvaluatePage() {
  await requireActor();
  return (
    <>
      <Link href="/shopping" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Shopping</Link>
      <PageHeader eyebrow="Shopping" title="Évaluer une pièce" subtitle="Cette pièce irait-elle avec ce que tu possèdes déjà ?" />
      <div className="space-y-16">
        <section>
          <h2 className="display-m mb-5">Avec une photo</h2>
          <EvaluatePhoto />
        </section>
        <section>
          <h2 className="display-m mb-5">Ou en la décrivant</h2>
          <SpecForm mode="create" submitLabel="Évaluer" />
        </section>
      </div>
    </>
  );
}
