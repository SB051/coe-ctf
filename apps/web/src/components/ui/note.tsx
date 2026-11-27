import { CheckCircle, Info, Warning, WarningCircle } from "@phosphor-icons/react/dist/ssr";
import { cn } from "@/lib/cn";

type Tone = "neutral" | "ok" | "fault" | "warn";
const styles: Record<Tone, string> = {
  neutral: "border-line bg-raised text-ink-2",
  ok: "border-accent/60 bg-accent/10 text-accent",
  fault: "border-danger/60 bg-danger/10 text-danger",
  warn: "border-line-strong bg-raised text-ink",
};
const icons = { neutral: Info, ok: CheckCircle, fault: WarningCircle, warn: Warning };

/** Inset message. Success is blue, errors red, warnings neutral with an icon (DESIGN.md 3.1). */
export function Note({ tone = "neutral", icon = tone !== "neutral", role, className, children }: { tone?: Tone; icon?: boolean; role?: "alert" | "status" | "note"; className?: string; children: React.ReactNode }) {
  const I = icons[tone];
  return (
    <div role={role} className={cn("flex items-start gap-2 rounded-control border px-3 py-2", styles[tone], className)}>
      {icon && <I size={18} weight={tone === "ok" ? "fill" : "regular"} aria-hidden className="mt-[0.2em] shrink-0" />}
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
