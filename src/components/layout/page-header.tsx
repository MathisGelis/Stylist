import { cn } from "@/lib/cn";

type Props = {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  size?: "xl" | "l";
  actions?: React.ReactNode;
  className?: string;
};

export function PageHeader({ eyebrow, title, subtitle, size = "l", actions, className }: Props) {
  return (
    <header className={cn("mb-8 flex items-end justify-between gap-6 md:mb-12", className)}>
      <div>
        {eyebrow && <p className="label mb-3 text-ink-muted">{eyebrow}</p>}
        <h1 className={size === "xl" ? "display-xl" : "display-l"}>{title}</h1>
        {subtitle && <p className="mt-3 max-w-xl text-ink-muted">{subtitle}</p>}
      </div>
      {actions && <div className="shrink-0">{actions}</div>}
    </header>
  );
}
