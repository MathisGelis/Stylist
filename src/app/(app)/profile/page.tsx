import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { db } from "@/lib/db";
import { aiProvider } from "@/modules/ai";
import { switchProfileAction } from "@/modules/auth/actions";
import { requireActor } from "@/modules/auth/service";
import { countGarments } from "@/modules/garments/list";
import { LocationSettings } from "@/components/profile/location-settings";

export const metadata = { title: "Profil" };
export const dynamic = "force-dynamic";

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-6 border-b border-stone py-4">
      <dt className="label text-ink-muted">{label}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

export default async function ProfilePage() {
  const actor = await requireActor();
  const me = await db().user.findUniqueOrThrow({ where: { id: actor.id }, select: { locationName: true, settings: true } });
  const [count, ai, pendingJobs, failedJobs] = await Promise.all([
    countGarments(db(), actor.id),
    aiProvider().health(),
    db().aiJob.count({ where: { userId: actor.id, status: { in: ["queued", "running"] } } }),
    db().aiJob.count({ where: { userId: actor.id, status: "failed" } }),
  ]);

  return (
    <>
      <PageHeader eyebrow="Profil" title={actor.name} />
      <dl className="max-w-xl">
        <Row label="Pièces">{count}</Row>
        <Row label="Analyse automatique">
          {ai.ok ? `Active · ${ai.model}` : <span className="text-danger">En pause{ai.detail ? ` — ${ai.detail}` : ""}</span>}
        </Row>
        <Row label="Analyses en attente">{pendingJobs}{failedJobs > 0 ? ` · ${failedJobs} en échec` : ""}</Row>
        <Row label="Version">0.1</Row>
      </dl>
      <div className="mt-14">
        <LocationSettings current={me.locationName} noRepeatYesterday={((me.settings ?? {}) as { noRepeatYesterday?: boolean }).noRepeatYesterday ?? false} />
      </div>
      <form action={switchProfileAction} className="mt-14">
        <Button variant="quiet" type="submit">Changer de profil</Button>
      </form>
    </>
  );
}
