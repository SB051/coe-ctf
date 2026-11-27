"use client";
import { CheckCircle, WarningCircle, X } from "@phosphor-icons/react";
import { createContext, useCallback, useContext, useState } from "react";
import { cn } from "@/lib/cn";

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
            className={cn(
              "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-panel border border-line-strong border-l-4 bg-surface px-4 py-3 text-ink shadow-(--float-shadow) animate-[toast-in_180ms_var(--ease-snap)]",
              t.tone === "ok" && "border-l-accent",
              t.tone === "fault" && "border-l-danger",
              t.tone === "neutral" && "border-l-ink-2",
            )}
          >
            {t.tone === "fault" ? <WarningCircle size={20} className="mt-0.5 shrink-0 text-danger" /> : <CheckCircle size={20} weight="fill" className="mt-0.5 shrink-0 text-accent" />}
            <p className="flex-1 text-sm">{t.message}</p>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="ปิดข้อความ" className="-m-1 grid size-8 place-items-center rounded-control text-ink-2 hover:text-ink">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
      <style>{`@keyframes toast-in{from{opacity:0;transform:translateY(8px)}}`}</style>
    </Ctx.Provider>
  );
}
