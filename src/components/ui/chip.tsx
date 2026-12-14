import { cn } from "@/lib/cn";

type ChipProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { selected?: boolean };

export function Chip({ selected, className, ...props }: ChipProps) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "label inline-flex h-8 shrink-0 items-center rounded-full px-4 transition-colors duration-150",
        selected
          ? "bg-ink text-ivory"
          : "bg-stone-soft text-ink hover:bg-stone",
        className,
      )}
      {...props}
    />
  );
}

export function ChipRow({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] md:mx-0 md:px-0", className)}>
      {children}
    </div>
  );
}

import Link from "next/link";

export function ChipLink({ selected, className, ...props }: React.ComponentProps<typeof Link> & { selected?: boolean }) {
  return (
    <Link
      aria-current={selected ? "true" : undefined}
      className={cn(
        "label inline-flex h-8 shrink-0 items-center rounded-full px-4 transition-colors duration-150",
        selected ? "bg-ink text-ivory" : "bg-stone-soft text-ink hover:bg-stone",
        className,
      )}
      {...props}
    />
  );
}
