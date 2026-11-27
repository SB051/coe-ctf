// Small presentational pieces shared by the learn pages (server-safe, no hooks).
import { Fire } from "@phosphor-icons/react/ssr";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";

export type LevelStats = {
  exp: number;
  level: number;
  isMax: boolean;
  current: number;
  span: number;
  percentage: number;
  streak: number;
};

/** Thin meter: `value` 0..100, always clamped (B11). */
export function Meter({ value, label, tone = "ink", className }: { value: number; label: string; tone?: "ink" | "ok"; className?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={cn("h-2 overflow-hidden rounded-full bg-paper", className)} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={v} aria-label={label}>
      <div className={cn("h-full rounded-full", tone === "ok" ? "bg-ok" : "bg-ink")} style={{ width: `${v}%` }} />
    </div>
  );
}

export function LevelStrip({ stats }: { stats: LevelStats }) {
  return (
    <div className="grid grid-cols-[auto_1fr] items-center gap-x-5 gap-y-3 rounded-panel border border-line bg-surface px-4 py-3 sm:grid-cols-[auto_1fr_auto] sm:px-5">
      <p className="font-display text-3xl font-bold tabular-nums">Lv {stats.level}</p>
      <div className="min-w-0">
        <Meter value={stats.percentage} label="EXP ในเลเวลนี้" />
        <p className="mt-1.5 text-sm text-ink-2 tabular-nums">
          {stats.isMax
            ? `เลเวลสูงสุดแล้ว · รวม ${formatNumber(stats.exp)} EXP`
            : `${formatNumber(stats.current)} / ${formatNumber(stats.span)} EXP ถึงเลเวลถัดไป · รวม ${formatNumber(stats.exp)} EXP`}
        </p>
      </div>
      <p
        className={cn("col-span-2 flex items-center gap-1.5 text-sm sm:col-span-1", stats.streak > 0 ? "text-ink" : "text-ink-2")}
        title="จำนวนวันติดกันที่เรียนผ่านอย่างน้อยหนึ่งหน้า (เวลาประเทศไทย)"
      >
        <Fire size={20} weight={stats.streak > 0 ? "fill" : "regular"} className={stats.streak > 0 ? "text-ch3" : "text-line-strong"} aria-hidden />
        <span>
          เรียนต่อเนื่อง <span className="font-semibold tabular-nums">{stats.streak}</span> วัน
        </span>
      </p>
    </div>
  );
}

export const percent = (earned: number, total: number) => (total > 0 ? (earned / total) * 100 : 0);

/** Course cover with a typographic fallback (no stock image). */
export function Cover({ url, name, className }: { url: string | null; name: string; className?: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element -- short-lived signed MinIO URL, not optimisable
    return <img src={url} alt="" className={cn("aspect-[16/9] w-full object-cover", className)} />;
  }
  return (
    <div aria-hidden className={cn("flex aspect-[16/9] w-full items-end bg-bezel p-4", className)}>
      <span className="line-clamp-2 font-display text-lg font-semibold text-chrome-ink">{name}</span>
    </div>
  );
}
