import { CheckCircle, Info, Warning, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "ok" | "fault" | "warn";
const styles: Record<Tone, string> = {
  neutral: "border-line bg-surface text-ink",
  ok: "border-accent bg-selected text-ink",
  fault: "border-danger-bg bg-danger-bg text-danger",
  warn: "border-line-strong bg-surface text-ink",
};
const iconColor: Record<Tone, string> = { neutral: "text-ink-2", ok: "text-accent", fault: "text-danger", warn: "text-ink" };
const icons = { neutral: Info, ok: CheckCircle, fault: WarningCircle, warn: Warning };

/** Inset message. Success is blue, errors red, warnings neutral with an icon (DESIGN.md 3.1). */
export function Note({ tone = "neutral", icon = tone !== "neutral", role, className, children }: { tone?: Tone; icon?: boolean; role?: "alert" | "status" | "note"; className?: string; children: React.ReactNode }) {
  const I = icons[tone];
  return (
    <div role={role} className={cn("flex items-start gap-2.5 rounded-control border px-3.5 py-3 text-label leading-[1.7]", styles[tone], className)}>
      {icon && <I size={20} weight={tone === "ok" ? "fill" : "regular"} aria-hidden className={cn("mt-0.5 shrink-0", iconColor[tone])} />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
