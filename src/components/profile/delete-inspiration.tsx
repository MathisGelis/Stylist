"use client";

import { Button } from "@/components/ui/button";
import { deleteInspirationAction } from "@/modules/inspirations/actions";

export function DeleteInspiration({ id }: { id: string }) {
  return (
    <Button variant="link" className="text-danger" onClick={() => { if (confirm("Supprimer cette inspiration ?")) void deleteInspirationAction(id); }}>
      Supprimer
    </Button>
  );
}
