"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip, ChipRow } from "@/components/ui/chip";
import { Sheet } from "@/components/ui/sheet";
import { useToast } from "@/components/ui/toast";

export function Demo() {
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState("Quotidien");
  const toast = useToast();
  return (
    <div className="space-y-8">
      <ChipRow>
        {["Quotidien", "Travail", "Dîner", "Soirée", "Voyage"].map((o) => (
          <Chip key={o} selected={sel === o} onClick={() => setSel(o)}>{o}</Chip>
        ))}
      </ChipRow>
      <div className="flex flex-wrap items-center gap-4">
        <Button onClick={() => setOpen(true)}>Ouvrir un sheet</Button>
        <Button variant="quiet" onClick={() => toast.show({ message: "Tenue ajoutée au journal.", actionLabel: "Annuler" })}>
          Afficher un toast
        </Button>
        <Button variant="link">Lien discret</Button>
      </div>
      <Sheet open={open} onClose={() => setOpen(false)} title="Remplacer le pull">
        <p className="text-ink-muted">Contenu du sheet.</p>
      </Sheet>
    </div>
  );
}
