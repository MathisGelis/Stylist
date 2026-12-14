"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera } from "lucide-react";
import { Button } from "@/components/ui/button";

export function EvaluatePhoto() {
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
    const res = await fetch("/api/shopping/evaluate", { method: "POST", body });
    const json = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
    if (!res.ok || !json.id) { setBusy(false); setError(json.error ?? "Échec de l'envoi."); return; }
    router.push(`/shopping/wishlist/${json.id}`);
  }

  return (
    <div>
      <Button variant="quiet" disabled={busy} onClick={() => input.current?.click()}><Camera size={20} strokeWidth={1.25} />{busy ? "Envoi…" : "Prendre ou choisir une photo"}</Button>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="hidden" onChange={(e) => { void send(e.target.files?.[0]); e.target.value = ""; }} />
      <p className="mt-3 max-w-md text-[13px] text-ink-muted">En magasin ou sur une photo. L&apos;analyse automatique propose une description, que tu peux corriger avant de lire le score.</p>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
    </div>
  );
}
