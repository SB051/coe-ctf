import { cn } from "@/lib/cn";

/**
 * DESIGN.md section 6. Status mapping: live = strong; open / registered / published = accent;
 * upcoming / ended / draft = neutral; errors and disabled accounts = danger.
 */
export type BadgeTone = "neutral" | "outline" | "inverse" | "accent" | "strong" | "danger";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line-strong text-ink-2",
  outline: "border-line-strong text-ink",
  inverse: "border-ink bg-ink text-paper",
  accent: "border-transparent bg-selected text-accent",
  strong: "border-accent-fill bg-accent-fill text-on-accent",
  danger: "border-transparent bg-danger-bg text-danger",
};

export function Badge({ tone = "neutral", className, children }: { tone?: BadgeTone; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-tag border px-2 text-xs leading-none font-semibold whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}
