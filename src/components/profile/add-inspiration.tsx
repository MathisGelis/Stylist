"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ImagePlus, Link2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

export function AddInspiration() {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [url, setUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  async function post(init: RequestInit): Promise<boolean> {
    const res = await fetch("/api/inspirations", { method: "POST", ...init });
    if (res.ok) return true;
    setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Échec de l'import.");
    return false;
  }

  async function upload(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    setError(null);
    let ok = 0;
    for (const file of Array.from(files)) {
      const body = new FormData();
      body.set("file", file);
      if (await post({ body })) ok++;
    }
    setBusy(false);
    if (ok > 0) {
      setOpen(false);
      toast.show({ message: `${ok} image${ok > 1 ? "s" : ""} ajoutée${ok > 1 ? "s" : ""}.` });
      router.refresh();
    }
  }

  async function fromUrl(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const ok = await post({ headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
    setBusy(false);
    if (ok) {
      setUrl("");
      setOpen(false);
      toast.show({ message: "Image ajoutée." });
      router.refresh();
    }
  }

  return (
    <>
      <Button variant="quiet" aria-label="Ajouter une inspiration" onClick={() => setOpen(true)}><Plus size={20} strokeWidth={1.25} /><span className="hidden sm:inline">Ajouter</span></Button>
      <Sheet open={open} onClose={() => setOpen(false)} title="Ajouter une inspiration">
        <div className="space-y-8">
          <div>
            <Button variant="quiet" className="w-full" disabled={busy} onClick={() => input.current?.click()}><ImagePlus size={20} strokeWidth={1.25} />Choisir dans la galerie</Button>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="hidden" onChange={(e) => { void upload(e.target.files); e.target.value = ""; }} />
            <p className="mt-3 text-[13px] text-ink-muted">Depuis Pinterest : « Enregistrer l&apos;image » ou une capture d&apos;écran, puis choisis-la ici.</p>
          </div>
          <form onSubmit={fromUrl}>
            <label className="label text-ink-muted" htmlFor="insp-url">Adresse d&apos;une image</label>
            <div className="mt-2 flex gap-2">
              <input id="insp-url" type="url" required placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} className="h-11 min-w-0 flex-1 rounded-sm border border-stone bg-paper px-3 text-[15px]" />
              <Button type="submit" disabled={busy || !url}><Link2 size={18} strokeWidth={1.25} /></Button>
            </div>
            <p className="mt-2 text-[13px] text-ink-muted">Lien direct vers l&apos;image (se terminant par .jpg, .png…), pas vers une page.</p>
          </form>
          {error && <p role="alert" className="text-danger">{error}</p>}
        </div>
      </Sheet>
    </>
  );
}
