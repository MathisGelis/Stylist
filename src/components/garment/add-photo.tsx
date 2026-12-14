"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { Button } from "@/components/ui/button";

export function AddPhoto({ garmentId }: { garmentId: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    const body = new FormData();
    body.set("file", file);
    const res = await fetch(`/api/garments/${garmentId}/photo`, { method: "POST", body });
    setBusy(false);
    if (!res.ok) { setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "Échec de l'envoi."); return; }
    router.refresh();
  }

  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 text-center">
      <Button variant="quiet" disabled={busy} onClick={() => input.current?.click()}><Camera size={20} strokeWidth={1.25} />{busy ? "Envoi…" : "Ajouter une photo"}</Button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ""; }} />
      {error && <p role="alert" className="text-[13px] text-danger">{error}</p>}
    </div>
  );
}
