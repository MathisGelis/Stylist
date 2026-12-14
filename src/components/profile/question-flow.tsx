"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { cn } from "@/lib/cn";
import { COLOR_FAMILY_HEX, type ColorFamily } from "@/modules/garments/constants";
import { completeQuestionnaireAction, saveAnswerAction, skipQuestionAction } from "@/modules/profile/actions";
import { QUESTIONS, type Answers } from "@/modules/profile/questionnaire";

export function QuestionFlow({ initialAnswers, startIndex }: { initialAnswers: Answers; startIndex: number }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<Answers>(initialAnswers);
  const [index, setIndex] = useState(Math.min(startIndex, QUESTIONS.length - 1));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  const q = QUESTIONS[index]!;
  const value = answers[q.id];
  const isLast = index === QUESTIONS.length - 1;

  function finishOrNext() {
    if (isLast) {
      start(async () => {
        await completeQuestionnaireAction();
        router.push("/discover/style");
      });
    } else setIndex(index + 1);
  }

  function choose(next: string | string[] | number, advance: boolean) {
    setAnswers({ ...answers, [q.id]: next });
    setError(null);
    start(async () => {
      const r = await saveAnswerAction(q.id, next);
      if (!r.ok) setError(r.error);
      else if (advance) finishOrNext();
    });
  }

  function skip() {
    start(async () => {
      await skipQuestionAction(q.id);
      finishOrNext();
    });
  }

  const multi = q.kind === "multi" ? ((value as string[] | undefined) ?? []) : [];

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-10 h-px bg-stone" role="progressbar" aria-label="Progression" aria-valuemin={0} aria-valuemax={QUESTIONS.length} aria-valuenow={index + 1}>
        <div className="h-px bg-ink transition-all duration-[400ms]" style={{ width: `${((index + 1) / QUESTIONS.length) * 100}%` }} />
      </div>
      <p className="label mb-4 text-ink-muted">Question {index + 1} sur {QUESTIONS.length}</p>
      <h1 className="display-l">{q.title}</h1>
      {q.hint && <p className="mt-3 text-ink-muted">{q.hint}</p>}

      <div className="mt-10">
        {q.kind === "single" && (
          <div className="grid gap-2">
            {q.options.map(([k, l]) => (
              <button key={k} onClick={() => choose(k, true)}
                className={cn("flex min-h-14 items-center justify-between rounded-sm px-5 text-left text-[17px] transition-colors", value === k ? "bg-ink text-ivory" : "bg-stone-soft hover:bg-stone")}>
                {l}{value === k && <Check size={18} strokeWidth={1.5} />}
              </button>
            ))}
          </div>
        )}

        {q.kind === "scale" && (
          <div className="grid gap-2">
            {q.labels.map((l, i) => (
              <button key={l} onClick={() => choose(i + 1, true)}
                className={cn("flex min-h-14 items-center rounded-sm px-5 text-left text-[17px] transition-colors", value === i + 1 ? "bg-ink text-ivory" : "bg-stone-soft hover:bg-stone")}>{l}</button>
            ))}
          </div>
        )}

        {q.kind === "multi" && q.display === "swatches" && (
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4">
            {q.options.map(([k, l]) => {
              const on = multi.includes(k);
              return (
                <button key={k} aria-pressed={on} onClick={() => choose(on ? multi.filter((x) => x !== k) : [...multi, k], false)} className="flex flex-col items-center gap-2">
                  <span className={cn("flex h-14 w-14 items-center justify-center rounded-full border transition-shadow", on ? "border-ink ring-2 ring-ink ring-offset-2 ring-offset-ivory" : "border-stone")} style={{ background: COLOR_FAMILY_HEX[k as ColorFamily] }}>
                    {on && <Check size={18} strokeWidth={1.75} className={k === "white" || k === "cream" || k === "beige" || k === "yellow" || k === "pink" ? "text-ink" : "text-ivory"} />}
                  </span>
                  <span className="text-[13px]">{l}</span>
                </button>
              );
            })}
          </div>
        )}

        {q.kind === "multi" && q.display !== "swatches" && (
          <div className="flex flex-wrap gap-2">
            {q.options.map(([k, l]) => {
              const on = multi.includes(k);
              const full = !on && q.max !== undefined && multi.length >= q.max;
              return <Chip key={k} selected={on} disabled={full} className="h-10 text-[12px]" onClick={() => choose(on ? multi.filter((x) => x !== k) : [...multi, k], false)}>{l}</Chip>;
            })}
          </div>
        )}
      </div>

      {error && <p role="alert" className="mt-6 text-danger">{error}</p>}

      <div className="mt-12 flex items-center justify-between">
        <Button variant="link" disabled={index === 0 || pending} onClick={() => setIndex(index - 1)}>Retour</Button>
        <div className="flex items-center gap-4">
          <Button variant="link" disabled={pending} onClick={skip}>Passer</Button>
          {(q.kind === "multi" || value !== undefined) && (
            <Button disabled={pending} onClick={finishOrNext}>{isLast ? "Terminer" : "Continuer"}</Button>
          )}
        </div>
      </div>
      <p className="mt-6 text-[13px] text-ink-muted">Tes réponses sont enregistrées au fur et à mesure. Tu pourras tout modifier plus tard.</p>
    </div>
  );
}
