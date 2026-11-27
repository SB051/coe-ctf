import { cn } from "@/lib/cn";

/** DESIGN.md section 6: metadata greys/ink, positive or live state in blue, errors in red. */
export type BadgeTone = "neutral" | "outline" | "inverse" | "accent" | "strong" | "danger";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line text-ink-2",
  outline: "border-line-strong text-ink",
  inverse: "border-ink bg-ink text-paper",
  accent: "border-accent/60 bg-accent/10 text-accent",
  strong: "border-accent-fill bg-accent-fill text-on-accent",
  danger: "border-danger/60 bg-danger/10 text-danger",
};

export function Badge({ tone = "neutral", className, children }: { tone?: BadgeTone; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-tag border px-2 text-xs font-medium whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}
