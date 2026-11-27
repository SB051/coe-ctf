"use client";
import { X } from "@phosphor-icons/react";
import { useEffect, useId, useRef } from "react";

type DialogProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  /** Footer buttons, right-aligned. Put the confirming action last. */
  actions?: React.ReactNode;
  children?: React.ReactNode;
};

/** Native modal <dialog>: focus trap, Esc and inert background come from the browser. */
export function Dialog({ open, onClose, title, description, actions, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby={titleId}
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-dialog border border-line bg-surface p-0 text-ink shadow-[0_24px_60px_-20px_rgb(30_38_48/0.45)] open:animate-[dialog-in_180ms_var(--ease-snap)]"
    >
      <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
        <div>
          <h2 id={titleId} className="font-display text-lg font-semibold">{title}</h2>
          {description && <p className="mt-1 text-sm text-ink-2">{description}</p>}
        </div>
        <button type="button" onClick={onClose} className="-m-1 grid size-9 place-items-center rounded-control text-ink-2 hover:bg-ink/6" aria-label="ปิด">
          <X size={18} />
        </button>
      </div>
      {children && <div className="px-5 py-4">{children}</div>}
      {actions && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-paper/50 px-5 py-3">{actions}</div>}
      <style>{`@keyframes dialog-in{from{opacity:0;transform:translateY(6px) scale(.98)}}`}</style>
    </dialog>
  );
}
