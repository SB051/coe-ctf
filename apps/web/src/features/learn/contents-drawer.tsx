"use client";
import { List, X } from "@phosphor-icons/react";
import { useRef } from "react";

/**
 * Phone/tablet course contents: a button that opens a left drawer over a scrim (proto/Reader).
 * Native modal <dialog> (like components/ui/dialog): focus trap, Esc, inert page and focus return come from the browser;
 * reduced motion is handled globally in globals.css.
 */
export function ContentsDrawer({ courseName, pageTitle, children }: { courseName: string; pageTitle: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();

  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.showModal()}
        aria-haspopup="dialog"
        aria-controls="course-contents"
        className="flex min-h-13 w-full items-center gap-2.5 rounded-control border border-line bg-surface px-3.5 py-2 text-left lg:hidden"
      >
        <List size={20} aria-hidden className="shrink-0" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs text-ink-2">สารบัญ · {courseName}</span>
          <span className="block truncate font-semibold">{pageTitle}</span>
        </span>
      </button>
      <dialog
        ref={ref}
        id="course-contents"
        aria-label="สารบัญคอร์ส"
        // Backdrop clicks land on the <dialog> itself (the panel content sits in the inner div); any link click closes too.
        onClick={(e) => (e.target === ref.current || (e.target as Element).closest("a")) && close()}
        className="fixed inset-y-0 left-0 m-0 h-dvh max-h-dvh w-85 max-w-[90vw] border-r border-line bg-paper text-ink open:animate-[drawer-in_160ms_var(--ease-snap)] lg:hidden"
      >
        <div className="h-full overflow-y-auto overscroll-contain px-4 pt-2 pb-6">
          <div className="flex justify-end">
            {/* First focusable element, so showModal() lands focus here. */}
            <button type="button" onClick={close} aria-label="ปิดสารบัญ" className="grid size-11 place-items-center rounded-control text-ink hover:bg-raised">
              <X size={22} />
            </button>
          </div>
          {children}
        </div>
        <style>{`@keyframes drawer-in{from{transform:translateX(-100%)}}`}</style>
      </dialog>
    </>
  );
}
