import { BottomNav, TopNav } from "./nav";
import { ToastProvider } from "@/components/ui/toast";
import { Shortcuts } from "./shortcuts";

export function AppShell({ userName, children }: { userName: string; children: React.ReactNode }) {
  return (
    <ToastProvider>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[60] focus:rounded-sm focus:bg-ink focus:px-4 focus:py-2 focus:text-ivory">Aller au contenu</a>
      <Shortcuts />
      <TopNav userName={userName} />
      <main id="main" tabIndex={-1} className="mx-auto w-full max-w-[1280px] px-5 pb-28 pt-8 md:px-12 md:pt-12 lg:px-20 lg:pb-20">
        {children}
      </main>
      <BottomNav />
    </ToastProvider>
  );
}
