import { PageHeader } from "@/components/layout/page-header";
import { UploadForm } from "@/components/garment/upload-form";

export const metadata = { title: "Ajouter des pièces" };

export default function NewGarmentPage() {
  return (
    <>
      <PageHeader eyebrow="Dressing" title="Ajouter des pièces" />
      <UploadForm />
    </>
  );
}
