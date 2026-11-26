import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "signal" | "ok" | "fault" | "warn" | "ch2" | "ch3" | "ch4";

const tones: Record<BadgeTone, string> = {
  neutral: "border-line-strong text-ink-2 bg-surface",
  signal: "border-[#d9ad00] bg-signal text-ink",
  ok: "border-ok/40 bg-ok/8 text-ok",
  fault: "border-fault/40 bg-fault/8 text-fault",
  warn: "border-warn-ink/40 bg-signal/15 text-warn-ink",
  ch2: "border-ch2/40 bg-ch2/8 text-ch2",
  ch3: "border-ch3/40 bg-ch3/8 text-ch3",
  ch4: "border-ch4/40 bg-ch4/8 text-ch4",
};

/** Stable channel color per category (same everywhere): pass the category's sort index. */
export const categoryChannel = (index: number): BadgeTone => (["ch2", "ch3", "ch4", "signal"] as const)[index % 4]!;

export function Badge({ tone = "neutral", className, children }: { tone?: BadgeTone; className?: string; children: React.ReactNode }) {
  return (
    <span className={cn("inline-flex h-6 items-center gap-1 rounded-tag border px-2 text-xs font-medium whitespace-nowrap", tones[tone], className)}>
      {children}
    </span>
  );
}

/** Solid fill for category stripes/bars, matching `categoryChannel`. */
export const channelFill: Record<BadgeTone, string> = {
  neutral: "bg-line-strong", signal: "bg-signal", ok: "bg-ok", fault: "bg-fault", warn: "bg-warn-ink",
  ch2: "bg-ch2", ch3: "bg-ch3", ch4: "bg-ch4",
};
