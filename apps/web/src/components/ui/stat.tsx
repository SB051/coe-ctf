import { cn } from "@/lib/cn";

/** Stat card for a <dl> strip: label, display-size value, optional sub line. `small` for long values (dates). */
export function Stat({ label, sub, small, className, children }: { label: string; sub?: React.ReactNode; small?: boolean; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("flex min-w-0 flex-col rounded-panel border border-line bg-surface px-5 py-4", className)}>
      <dt className="text-label text-ink-2">{label}</dt>
      <dd className={cn("font-display font-bold tabular-nums", small ? "text-xl" : "text-3xl")}>{children}</dd>
      {sub && <dd className="text-sm text-ink-2">{sub}</dd>}
    </div>
  );
}
