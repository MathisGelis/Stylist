import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { OutfitCard } from "@/components/outfit/outfit-card";
import { formatDayLabel, todayIn } from "@/lib/dates";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { getOutfit } from "@/modules/outfits/service";

export const dynamic = "force-dynamic";

export default async function OutfitPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requireActor();
  const outfit = await getOutfit(db(), actor.id, (await params).id);
  if (!outfit) notFound();
  const user = await db().user.findUniqueOrThrow({ where: { id: actor.id }, select: { timezone: true } });
  return (
    <>
      <Link href="/outfits/journal" className="label mb-6 inline-flex items-center gap-1 text-ink-muted hover:text-ink"><ChevronLeft size={16} strokeWidth={1.5} />Journal</Link>
      <p className="label mb-3 text-ink-muted">{formatDayLabel(outfit.forDate)}</p>
      <OutfitCard outfit={outfit} canWear={outfit.forDate === todayIn(user.timezone)} />
      <p className="mt-12"><Link href={`/couple?occasion=${outfit.occasion}`} className="text-olive-deep underline underline-offset-4">Composer à deux pour cette occasion</Link></p>
    </>
  );
}
