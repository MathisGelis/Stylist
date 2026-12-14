import { BottomNav, TopNav } from "./nav";
import { ToastProvider } from "@/components/ui/toast";

export function AppShell({ userName, children }: { userName: string; children: React.ReactNode }) {
  return (
    <ToastProvider>
      <TopNav userName={userName} />
      <main className="mx-auto w-full max-w-[1280px] px-5 pb-28 pt-8 md:px-12 md:pt-12 lg:px-20 lg:pb-20">
        {children}
      </main>
      <BottomNav />
    </ToastProvider>
  );
}
