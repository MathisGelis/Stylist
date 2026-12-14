"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { deleteWishAction, markBoughtAction, setWishStatusAction } from "@/modules/shopping/actions";

export function WishActions({ id, status, canBuy }: { id: string; status: string; canBuy: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const setStatus = (s: string) => start(async () => { const r = await setWishStatusAction(id, s); if (!r.ok) setError(r.error); else router.refresh(); });

  if (status === "bought") return <p className="text-ink-muted">Cette pièce est dans ton dressing.</p>;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-6">
        {status !== "wanted" && <Button variant="quiet" disabled={pending} onClick={() => setStatus("wanted")}>Ajouter à mes envies</Button>}
        <Button disabled={pending || !canBuy} onClick={() => start(async () => {
          const r = await markBoughtAction(id);
          if (!r.ok) { setError(r.error); return; }
          router.push(`/wardrobe/${r.garmentId}`);
        })}>Je l&apos;ai achetée</Button>
        {status !== "dropped" ? (
          <Button variant="link" className="text-ink-muted" disabled={pending} onClick={() => setStatus("dropped")}>Abandonner</Button>
        ) : (
          <Button variant="link" disabled={pending} onClick={() => setStatus("idea")}>Reprendre</Button>
        )}
        <Button variant="link" className="text-danger" disabled={pending} onClick={() => { if (confirm("Supprimer cette envie ?")) start(async () => { await deleteWishAction(id); router.push("/shopping/wishlist"); }); }}>Supprimer</Button>
      </div>
      {error && <p role="alert" className="mt-3 text-danger">{error}</p>}
    </div>
  );
}
