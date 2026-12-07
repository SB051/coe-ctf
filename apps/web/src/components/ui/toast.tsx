"use client";
import { CheckCircle, Info, WarningCircle, X } from "@phosphor-icons/react";
import { createContext, useCallback, useContext, useState } from "react";

type Toast = { id: number; tone: "ok" | "fault" | "neutral"; message: string };
const Ctx = createContext<(message: string, tone?: Toast["tone"]) => void>(() => {});

/** `const toast = useToast(); toast("บันทึกแล้ว")` or `toast("ส่งไม่สำเร็จ ลองใหม่", "fault")` */
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((t) => t.id !== id)), []);
  const push = useCallback(
    (message: string, tone: Toast["tone"] = "ok") => {
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-3), { id, tone, message }]);
      setTimeout(() => dismiss(id), 5000);
    },
    [dismiss],
  );
  return (
    <Ctx.Provider value={push}>
      {children}
      <div aria-live="polite" role="status" className="pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-end gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6">
        {items.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex min-h-13 w-full items-center gap-3 rounded-xl border border-line-strong bg-raised py-2.5 pr-2.5 pl-4 text-base text-ink animate-[toast-in_240ms_var(--ease-snap)] sm:max-w-[420px]"
          >
            {t.tone === "fault" ? (
              <WarningCircle size={22} aria-hidden className="shrink-0 text-danger" />
            ) : t.tone === "ok" ? (
              <CheckCircle size={22} weight="fill" aria-hidden className="shrink-0 text-accent" />
            ) : (
              <Info size={22} aria-hidden className="shrink-0 text-ink-2" />
            )}
            <p className="flex-1">{t.message}</p>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="ปิดข้อความ" className="grid size-10 shrink-0 place-items-center rounded-control text-ink transition-colors duration-120 hover:bg-surface">
              <X size={18} />
            </button>
          </div>
        ))}
      </div>
      <style>{`@keyframes toast-in{from{opacity:0;transform:translateY(16px)}}`}</style>
    </Ctx.Provider>
  );
}
