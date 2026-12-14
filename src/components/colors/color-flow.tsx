"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { measurePhotoAction, saveColorAnswerAction } from "@/modules/colors/actions";
import { COLOR_QUESTIONS, type ColorAnswers } from "@/modules/colors/colorimetry";

type Point = { x: number; y: number };
type Targets = Partial<Record<"skin" | "hair" | "eye" | "white", Point>>;
const TARGETS: { id: keyof Targets; label: string; hint: string }[] = [
  { id: "white", label: "Feuille blanche", hint: "Touche la feuille blanche." },
  { id: "skin", label: "Peau", hint: "Touche ta joue, à la lumière." },
  { id: "hair", label: "Cheveux", hint: "Touche tes cheveux à leur couleur naturelle." },
  { id: "eye", label: "Iris", hint: "Touche la couleur de ton iris." },
];

export function ColorFlow({ initialAnswers, startIndex }: { initialAnswers: ColorAnswers; startIndex: number }) {
  const router = useRouter();
  const [answers, setAnswers] = useState<ColorAnswers>(initialAnswers);
  const [index, setIndex] = useState(startIndex);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Étape photo
  const [imageId, setImageId] = useState<string | null>(null);
  const [points, setPoints] = useState<Targets>({});
  const [active, setActive] = useState<keyof Targets>("white");
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const total = COLOR_QUESTIONS.length;
  const q = COLOR_QUESTIONS[index];
  const photoStep = index >= total;

  function choose(value: string) {
    if (!q) return;
    setAnswers({ ...answers, [q.id]: value });
    setError(null);
    start(async () => {
      const r = await saveColorAnswerAction(q.id, value);
      if (!r.ok) { setError(r.error); return; }
      setIndex((i) => i + 1);
    });
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    setError(null);
    const body = new FormData();
    body.set("file", file);
    const res = await fetch("/api/colorimetry", { method: "POST", body });
    const json = (await res.json().catch(() => ({}))) as { imageId?: string; error?: string };
    setUploading(false);
    if (!res.ok || !json.imageId) { setError(json.error ?? "Échec de l'envoi."); return; }
    setImageId(json.imageId);
    setPoints({});
    setActive("white");
  }

  function tap(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const p = { x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height };
    setPoints((prev) => ({ ...prev, [active]: p }));
    const next = TARGETS.find((t) => t.id !== active && !points[t.id]);
    if (next) setActive(next.id);
  }

  function measure() {
    if (!imageId) return;
    start(async () => {
      const r = await measurePhotoAction(imageId, points);
      if (!r.ok) { setError(r.error); return; }
      router.push("/discover/colors");
    });
  }

  const allPlaced = TARGETS.every((t) => points[t.id]);

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-10 h-px bg-stone" role="progressbar" aria-label="Progression" aria-valuemin={0} aria-valuemax={total + 1} aria-valuenow={Math.min(index + 1, total + 1)}>
        <div className="h-px bg-ink transition-all duration-[400ms]" style={{ width: `${(Math.min(index + 1, total + 1) / (total + 1)) * 100}%` }} />
      </div>

      {!photoStep && q && (
        <>
          <p className="label mb-4 text-ink-muted">Question {index + 1} sur {total}</p>
          <h1 className="display-l">{q.title}</h1>
          {q.hint && <p className="mt-3 text-ink-muted">{q.hint}</p>}
          <div className="mt-10 grid gap-2">
            {q.options.map(([k, l]) => (
              <button key={k} disabled={pending} onClick={() => choose(k)}
                className={cn("flex min-h-14 items-center justify-between rounded-sm px-5 text-left text-[17px] transition-colors", answers[q.id] === k ? "bg-ink text-ivory" : "bg-stone-soft hover:bg-stone")}>
                {l}{answers[q.id] === k && <Check size={18} strokeWidth={1.5} />}
              </button>
            ))}
          </div>
          <div className="mt-10 flex items-center justify-between">
            <Button variant="link" disabled={index === 0 || pending} onClick={() => setIndex(index - 1)}>Retour</Button>
            <Button variant="link" disabled={pending} onClick={() => setIndex(index + 1)}>Passer</Button>
          </div>
        </>
      )}

      {photoStep && (
        <>
          <p className="label mb-4 text-ink-muted">Photo facultative</p>
          <h1 className="display-l">Affiner avec une photo</h1>
          <p className="mt-3 text-ink-muted">À la lumière du jour, sans maquillage si possible, avec une feuille blanche tenue contre ton visage. Je mesure les couleurs aux points que tu touches. La photo reste privée.</p>

          {!imageId ? (
            <div className="mt-10 flex flex-wrap items-center gap-4">
              <Button variant="quiet" disabled={uploading} onClick={() => input.current?.click()}>{uploading ? "Envoi…" : "Choisir une photo"}</Button>
              <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" capture="user" className="hidden" onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = ""; }} />
              <Button variant="link" onClick={() => router.push("/discover/colors")}>Passer, voir mon résultat</Button>
            </div>
          ) : (
            <div className="mt-8">
              <ul className="mb-4 flex flex-wrap gap-2">
                {TARGETS.map((t) => (
                  <li key={t.id}>
                    <button onClick={() => setActive(t.id)} className={cn("label inline-flex h-9 items-center gap-2 rounded-full px-4", active === t.id ? "bg-ink text-ivory" : "bg-stone-soft")}>
                      {points[t.id] && <Check size={14} strokeWidth={1.75} />}{t.label}
                    </button>
                  </li>
                ))}
              </ul>
              <p className="mb-3 text-[14px] text-ink-muted">{TARGETS.find((t) => t.id === active)?.hint}</p>
              <div className="relative cursor-crosshair overflow-hidden rounded-sm bg-stone-soft" onClick={tap} role="img" aria-label="Photo : touche les points à mesurer">
                {/* eslint-disable-next-line @next/next/no-img-element -- dérivé déjà généré */}
                <img src={`/api/images/display/${imageId}.webp`} alt="" className="block h-auto w-full select-none" draggable={false} />
                {TARGETS.map((t) => points[t.id] && (
                  <span key={t.id} className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ivory bg-ink/70 px-1.5 text-[10px] text-ivory"
                    style={{ left: `${points[t.id]!.x * 100}%`, top: `${points[t.id]!.y * 100}%` }}>{t.label[0]}</span>
                ))}
              </div>
              <div className="mt-6 flex items-center gap-4">
                <Button disabled={!allPlaced || pending} onClick={measure}>{pending ? "Mesure…" : "Mesurer"}</Button>
                <Button variant="link" onClick={() => { setImageId(null); setPoints({}); }}>Changer de photo</Button>
              </div>
            </div>
          )}
        </>
      )}

      {error && <p role="alert" className="mt-6 text-danger">{error}</p>}
    </div>
  );
}
