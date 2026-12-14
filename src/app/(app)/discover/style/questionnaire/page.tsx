import { QuestionFlow } from "@/components/profile/question-flow";
import { db } from "@/lib/db";
import { requireActor } from "@/modules/auth/service";
import { firstUnansweredIndex } from "@/modules/profile/questionnaire";
import { getStyleProfile } from "@/modules/profile/service";

export const metadata = { title: "Questionnaire de style" };
export const dynamic = "force-dynamic";

export default async function QuestionnairePage({ searchParams }: { searchParams: Promise<{ restart?: string }> }) {
  const actor = await requireActor();
  const { restart } = await searchParams;
  const { answers } = await getStyleProfile(db(), actor.id);
  return <QuestionFlow initialAnswers={answers} startIndex={restart ? 0 : firstUnansweredIndex(answers)} />;
}
