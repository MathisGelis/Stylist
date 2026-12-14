"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, Shirt, Compass, ShoppingBag, User } from "lucide-react";
import { cn } from "@/lib/cn";

export const NAV_ITEMS = [
  { href: "/", label: "Aujourd'hui", Icon: CalendarDays },
  { href: "/wardrobe", label: "Dressing", Icon: Shirt },
  { href: "/discover", label: "Découvrir", Icon: Compass },
  { href: "/shopping", label: "Shopping", Icon: ShoppingBag },
  { href: "/profile", label: "Profil", Icon: User },
] as const;

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function BottomNav() {
  const pathname = usePathname();
  return (
    <nav
      aria-label="Navigation principale"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-stone bg-ivory pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <ul className="mx-auto flex max-w-xl">
        {NAV_ITEMS.map(({ href, label, Icon }) => {
          const active = isActive(pathname, href);
          return (
            <li key={href} className="flex-1">
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-16 flex-col items-center justify-center gap-1",
                  active ? "text-ink" : "text-ink-muted",
                )}
              >
                <Icon size={24} strokeWidth={active ? 1.5 : 1.25} />
                <span className="label text-[10px] tracking-[0.03em]">{label}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function TopNav({ userName }: { userName: string }) {
  const pathname = usePathname();
  return (
    <header className="hidden border-b border-stone lg:block">
      <div className="mx-auto flex h-20 max-w-[1280px] items-center justify-between px-20">
        <Link href="/" className="display-m">Stylist</Link>
        <nav aria-label="Navigation principale">
          <ul className="flex gap-10">
            {NAV_ITEMS.map(({ href, label }) => {
              const active = isActive(pathname, href);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "label pb-1 transition-colors",
                      active ? "border-b border-ink text-ink" : "text-ink-muted hover:text-ink",
                    )}
                  >
                    {label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <Link
          href="/profile"
          aria-label={`Profil de ${userName}`}
          className="display-m flex h-10 w-10 items-center justify-center rounded-full bg-stone-soft text-[20px]"
        >
          {userName.slice(0, 1).toUpperCase()}
        </Link>
      </div>
    </header>
  );
}
