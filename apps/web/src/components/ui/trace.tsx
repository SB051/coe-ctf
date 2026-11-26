import { cn } from "@/lib/cn";

/** [x 0..1, level 0 | 0.5 | 1]: a level holds until the next point, edges are vertical. */
export type TracePoint = readonly [number, number];

type Window = { from: number; to: number };
type Schedule = { registerStart: number; registerEnd: number; start: number; end: number };

/** Event schedule -> logic levels: registration open = 0.5, competition running = 1. */
export function traceLevels(s: Schedule, w: Window): TracePoint[] {
  const span = w.to - w.from || 1;
  const level = (t: number) => (t >= s.start && t < s.end ? 1 : t >= s.registerStart && t < s.registerEnd ? 0.5 : 0);
  const marks = [w.from, s.registerStart, s.registerEnd, s.start, s.end].filter((t) => t >= w.from && t < w.to).sort((a, b) => a - b);
  const pts: TracePoint[] = [];
  for (const t of marks) {
    const l = level(t);
    if (pts.at(-1)?.[1] !== l) pts.push([Math.round(((t - w.from) / span) * 1000) / 1000, l]);
  }
  pts.push([1, pts.at(-1)?.[1] ?? 0]);
  return pts;
}

/**
 * The signature logic-level line (DESIGN.md section 3). Color comes from `currentColor`.
 * Use only for the public schedule hero, active-nav steps and empty states.
 */
export function Trace({ points, animate, strokeWidth = 2, className }: { points: TracePoint[]; animate?: boolean; strokeWidth?: number; className?: string }) {
  const W = 1000;
  const H = 100;
  const pad = strokeWidth;
  const y = (l: number) => H - pad - l * (H - pad * 2);
  const d = points
    .map(([x, l], i) => {
      const X = x * W;
      if (i === 0) return `M${X} ${y(l)}`;
      return `H${X} V${y(l)}`;
    })
    .join(" ");
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden className={cn("overflow-visible", className)}>
      <path d={d} pathLength={1} fill="none" stroke="currentColor" strokeWidth={strokeWidth} vectorEffect="non-scaling-stroke" strokeLinejoin="miter" className={animate ? "trace-draw" : undefined} />
    </svg>
  );
}

/** Small rising-edge glyph for active navigation items. */
export function TraceStep({ active }: { active: boolean }) {
  return (
    <svg viewBox="0 0 14 12" aria-hidden className={cn("h-3 w-3.5 shrink-0", active ? "text-signal" : "text-transparent")}>
      <path d="M0 11 H5 V1 H14" fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
