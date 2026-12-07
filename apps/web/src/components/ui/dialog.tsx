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
  /** "alertdialog" for destructive confirms (danger button last, cancel secondary). */
  role?: "dialog" | "alertdialog";
  children?: React.ReactNode;
};

/**
 * Native modal <dialog>: focus trap, Esc and inert background come from the browser.
 * Centered card on desktop, bottom sheet under 640px (DESIGN.md 6).
 */
export function Dialog({ open, onClose, title, description, actions, role, children }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      role={role === "alertdialog" ? "alertdialog" : undefined}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby={titleId}
      aria-describedby={description ? descId : undefined}
      className={
        "m-auto max-h-[92dvh] w-[min(40rem,calc(100vw-2rem))] overflow-y-auto overscroll-contain rounded-dialog border border-line bg-surface p-5 text-ink sm:p-7 " +
        "max-sm:mb-0 max-sm:w-full max-sm:max-w-full max-sm:rounded-b-none max-sm:border-b-0 " +
        "open:animate-[dialog-in_160ms_var(--ease-snap)]"
      }
    >
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 id={titleId} className="font-display text-2xl font-bold sm:text-3xl">{title}</h2>
          {description && <p id={descId} className="mt-1 text-ink-2">{description}</p>}
        </div>
        <button type="button" onClick={onClose} className="-mt-1 -mr-2 grid size-11 shrink-0 place-items-center rounded-control text-ink-2 transition-colors duration-120 hover:bg-raised hover:text-ink" aria-label="ปิด">
          <X size={20} />
        </button>
      </div>
      {children && <div className="mt-5 text-md">{children}</div>}
      {actions && <div className="mt-6 flex flex-wrap justify-end gap-2">{actions}</div>}
      <style>{`@keyframes dialog-in{from{opacity:0;transform:translateY(8px)}}`}</style>
    </dialog>
  );
}
