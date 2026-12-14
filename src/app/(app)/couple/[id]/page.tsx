import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { DuoCard } from "@/components/couple/duo-card";
import { formatDayLabel, todayIn } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { getPairing } from "@/modules/couple/service";

export const dynamic = "force-dynamic";

export default async function PairingPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const pairing = await getPairing(db(), actor.id, (await params).id);
  if (!pairing) notFound();
  const user = await db().user.findUniqueOrThrow({ where: { id: actor.id }, select: { timezone: true } });
  return (
    <>
      <Link href="/couple" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Tenue à deux</Link>
      <p className="label mb-6 text-ink-muted">{formatDayLabel(pairing.forDate)}</p>
      <DuoCard pairing={pairing} canWear={pairing.forDate === todayIn(user.timezone)} />
    </>
  );
}
