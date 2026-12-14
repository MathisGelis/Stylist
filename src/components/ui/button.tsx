import Link from "next/link";
import { cn } from "@/lib/cn";

type Variant = "primary" | "quiet" | "link";

const base =
  "inline-flex items-center justify-center gap-2 text-[15px] font-medium transition-colors duration-150 disabled:opacity-40 disabled:pointer-events-none";
const variants: Record<Variant, string> = {
  primary: "h-11 rounded-sm bg-ink px-6 text-ivory hover:bg-ink-muted",
  quiet: "h-11 rounded-sm px-5 text-ink bg-stone-soft hover:bg-stone",
  link: "h-11 px-1 text-olive-deep underline underline-offset-4 decoration-1 hover:text-ink",
};

export function Button({
  variant = "primary",
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button className={cn(base, variants[variant], className)} {...props} />;
}

export function ButtonLink({
  variant = "primary",
  className,
  ...props
}: React.ComponentProps<typeof Link> & { variant?: Variant }) {
  return <Link className={cn(base, variants[variant], className)} {...props} />;
}
