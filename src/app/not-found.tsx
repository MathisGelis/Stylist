import { ButtonLink } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-[60dvh] max-w-md flex-col items-center justify-center px-5 py-24 text-center">
      <p className="label text-ink-muted">Erreur 404</p>
      <h1 className="display-l mt-4">Cette page est introuvable.</h1>
      <p className="mt-3 text-ink-muted">Elle n&apos;existe pas, ou elle n&apos;est pas accessible avec ce profil.</p>
      <ButtonLink href="/" className="mt-8">Retour à l&apos;accueil</ButtonLink>
    </main>
  );
}
