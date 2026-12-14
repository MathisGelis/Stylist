import { ColorFlow } from "@/components/colors/color-flow";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { COLOR_QUESTIONS, type ColorAnswers } from "@/modules/colors/colorimetry";
import { getColorProfile } from "@/modules/colors/profile-service";

export const metadata = { title: "Analyse de colorimétrie" };
export const dynamic = "force-dynamic";

export default async function ColorAnalysisPage({ searchParams }: { searchParams: Promise<{ photo?: string; restart?: string }> }) {
  const actor = await requireActor();
  const sp = await searchParams;
  const cp = await getColorProfile(db(), actor.id);
  const answers = (cp.answers ?? {}) as ColorAnswers;
  const first = COLOR_QUESTIONS.findIndex((q) => !answers[q.id]);
  const start = sp.photo ? COLOR_QUESTIONS.length : sp.restart || first === -1 ? 0 : first;
  return <ColorFlow initialAnswers={answers} startIndex={start} />;
}
