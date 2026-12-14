import { ButtonLink } from "@/components/ui/button";

type Props = {
  title: string;
  text?: string;
  action?: { label: string; href: string };
};

/** Cintre en trait fin : seule illustration de l'application. */
function HangerIllustration() {
  return (
    <svg width="72" height="56" viewBox="0 0 72 56" fill="none" aria-hidden className="text-taupe">
      <path
        d="M36 14c0-5 4-7 6.5-9.5S44 0 40 0s-8 3-8 7"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
        transform="translate(-2 3)"
      />
      <path d="M36 17 4 42c-2 1.6-.9 5 1.6 5h60.8c2.5 0 3.6-3.4 1.6-5L36 17Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
    </svg>
  );
}

export function EmptyState({ title, text, action }: Props) {
  return (
    <section className="mx-auto flex max-w-md flex-col items-center px-4 py-20 text-center md:py-28">
      <HangerIllustration />
      <h2 className="display-m mt-8">{title}</h2>
      {text && <p className="mt-3 text-ink-muted">{text}</p>}
      {action && (
        <ButtonLink href={action.href} className="mt-8">
          {action.label}
        </ButtonLink>
      )}
    </section>
  );
}
