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
              "pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-panel border-l-4 bg-bezel px-4 py-3 text-chrome-ink shadow-[0_12px_32px_-12px_rgb(30_38_48/0.6)] animate-[toast-in_180ms_var(--ease-snap)]",
              t.tone === "ok" && "border-l-signal",
              t.tone === "fault" && "border-l-fault",
              t.tone === "neutral" && "border-l-chrome-ink-2",
            )}
          >
            {t.tone === "fault" ? <WarningCircle size={20} className="mt-0.5 shrink-0 text-[#ff8a7f]" /> : <CheckCircle size={20} className="mt-0.5 shrink-0 text-signal" />}
            <p className="flex-1 text-sm">{t.message}</p>
            <button type="button" onClick={() => dismiss(t.id)} aria-label="ปิดข้อความ" className="chrome -m-1 grid size-8 place-items-center rounded-control text-chrome-ink-2 hover:text-chrome-ink">
              <X size={16} />
            </button>
          </div>
        ))}
      </div>
      <style>{`@keyframes toast-in{from{opacity:0;transform:translateY(8px)}}`}</style>
    </Ctx.Provider>
  );
}
