import "server-only";
import type { Db } from "@/lib/db";
import type { ComponentName } from "@/modules/styling";
import { learnWeights, type UsageResult, type UsageSample } from "./usage";
import { getPinned } from "./signals";

/** Tenues de la personne notées (aimées / écartées) ou portées, avec la note de chaque composante au moment de la proposition. */
export async function loadUsageSamples(db: Db, userId: string): Promise<UsageSample[]> {
  const rows = await db.outfit.findMany({
    where: { userId, OR: [{ status: "worn" }, { feedback: { some: { userId } } }] },
    select: { status: true, scoreBreakdown: true, feedback: { where: { userId }, select: { rating: true } } },
    orderBy: { createdAt: "desc" },
    take: 400,
  });
  const samples: UsageSample[] = [];
  for (const o of rows) {
    const components = ((o.scoreBreakdown ?? {}) as { components?: Partial<Record<ComponentName, number>> }).components;
    if (!components) continue;
    const rating = o.feedback[0]?.rating;
    const outcome = rating === 1 || rating === -1 ? rating : o.status === "worn" ? 1 : null;
    if (outcome) samples.push({ components, outcome });
  }
  return samples;
}

export async function getUsageLearning(db: Db, userId: string): Promise<{ result: UsageResult; enabled: boolean }> {
  const [samples, pinned] = await Promise.all([loadUsageSamples(db, userId), getPinned(db, userId)]);
  return { result: learnWeights(samples), enabled: !pinned.usageOff };
}
