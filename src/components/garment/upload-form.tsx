"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";

type Item = { file: File; url: string; state: "waiting" | "sending" | "done" | "error"; error?: string };

const ACCEPT = "image/jpeg,image/png,image/webp";

export function UploadForm() {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [busy, setBusy] = useState(false);
  const gallery = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);

  function add(files: FileList | null) {
    if (!files) return;
    const next = Array.from(files).map((file) => ({ file, url: URL.createObjectURL(file), state: "waiting" as const }));
    setItems((prev) => [...prev, ...next]);
  }

  async function send() {
    setBusy(true);
    let failures = 0;
    for (let i = 0; i < items.length; i++) {
      if (items[i]!.state === "done") continue;
      setItems((p) => p.map((it, j) => (j === i ? { ...it, state: "sending", error: undefined } : it)));
      try {
        const body = new FormData();
        body.set("file", items[i]!.file);
        const res = await fetch("/api/uploads", { method: "POST", body });
        const json = (await res.json()) as { error?: string };
        if (!res.ok) throw new Error(json.error ?? "Échec de l'envoi.");
        setItems((p) => p.map((it, j) => (j === i ? { ...it, state: "done" } : it)));
      } catch (e) {
        failures++;
        setItems((p) => p.map((it, j) => (j === i ? { ...it, state: "error", error: (e as Error).message } : it)));
      }
    }
    setBusy(false);
    if (failures === 0) router.push("/wardrobe");
  }

  const pending = items.filter((i) => i.state !== "done").length;

  return (
    <div>
      <p className="mb-8 max-w-md text-ink-muted">À plat ou sur cintre, fond uni, lumière du jour. Une pièce par photo.</p>

      <div className="flex flex-wrap gap-3">
        <Button variant="quiet" onClick={() => camera.current?.click()}><Camera size={20} strokeWidth={1.25} />Prendre une photo</Button>
        <Button variant="quiet" onClick={() => gallery.current?.click()}><ImagePlus size={20} strokeWidth={1.25} />Choisir dans la galerie</Button>
        <input ref={camera} type="file" accept={ACCEPT} capture="environment" className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
        <input ref={gallery} type="file" accept={ACCEPT} multiple className="hidden" onChange={(e) => { add(e.target.files); e.target.value = ""; }} />
      </div>

      {items.length > 0 && (
        <>
          <ul className="mt-10 grid grid-cols-3 gap-3 md:grid-cols-5 lg:grid-cols-6">
            {items.map((it, i) => (
              <li key={it.url}>
                <div className="relative aspect-[4/5] overflow-hidden rounded-sm bg-stone-soft">
                  {/* eslint-disable-next-line @next/next/no-img-element -- aperçu local (blob) */}
                  <img src={it.url} alt="" className="absolute inset-0 h-full w-full object-contain p-[6%]" />
                  {it.state === "sending" && <div className="absolute inset-x-0 bottom-0 h-px animate-pulse bg-olive" />}
                  {it.state === "done" && <span className="label absolute inset-x-0 bottom-0 bg-ivory/90 py-1 text-center">Envoyée</span>}
                </div>
                {it.state === "error" && <p className="mt-1 text-[13px] text-danger">{it.error}</p>}
                {it.state === "waiting" && !busy && (
                  <button className="label mt-1 text-ink-muted underline underline-offset-4" onClick={() => setItems((p) => p.filter((_, j) => j !== i))}>
                    Retirer
                  </button>
                )}
              </li>
            ))}
          </ul>
          <div className="mt-8 flex items-center gap-4">
            <Button onClick={send} disabled={busy || pending === 0}>
              {busy ? "Envoi…" : `Ajouter ${pending} pièce${pending > 1 ? "s" : ""}`}
            </Button>
            <p className="text-sm text-ink-muted">L&apos;analyse se fait en arrière-plan : tu peux quitter cette page.</p>
          </div>
        </>
      )}
    </div>
  );
}
