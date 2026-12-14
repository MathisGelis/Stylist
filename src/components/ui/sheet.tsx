"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/cn";

type SheetProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
};

/** Native <dialog> : focus trap, Échap et rôle gérés par le navigateur. */
export function Sheet({ open, onClose, title, children }: SheetProps) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      aria-labelledby="sheet-title"
      className={cn(
        "m-0 mt-auto w-full max-w-none rounded-t-[10px] bg-paper p-0 text-ink backdrop:bg-ink/30",
        "md:mb-0 md:ml-auto md:mr-0 md:mt-0 md:h-full md:max-h-none md:w-[440px] md:rounded-none",
        "open:animate-sheet-in",
      )}
    >
      <div className="max-h-[85dvh] overflow-y-auto px-5 pb-8 pt-5 md:max-h-none md:h-full md:px-8 md:pt-8">
        <div className="mb-6 flex items-start justify-between gap-4">
          <h2 id="sheet-title" className="display-m">{title}</h2>
          <button onClick={onClose} aria-label="Fermer" className="-mr-2 flex h-11 w-11 items-center justify-center">
            <X size={20} strokeWidth={1.25} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
