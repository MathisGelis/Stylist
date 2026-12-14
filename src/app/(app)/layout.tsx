import { AppShell } from "@/components/layout/app-shell";
import { requireActor } from "@/modules/auth/service";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const actor = await requireActor();
  return <AppShell userName={actor.name}>{children}</AppShell>;
}
