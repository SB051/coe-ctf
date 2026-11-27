import { answerMatches } from "../../lib/answers";

/** Pure rules for the learn slice: level math, streak, answer check. */

export type LevelInfo = {
  exp: number;
  level: number;
  maxLevel: number;
  isMax: boolean;
  /** EXP gained inside the current level, and the EXP span of that level (0 at max level). */
  current: number;
  span: number;
  /** 0..100, never above 100 (legacy B11 could show 300%). */
  percentage: number;
};

/**
 * Level from cumulative thresholds `{ "1": 100, "2": 200, ... }` (EXP needed to REACH level N).
 * Keys are sorted numerically (legacy relied on dict order, B12). No table -> level 0, bar 0/100.
 */
export function levelFor(exp: number, table: unknown): LevelInfo {
  const steps = Object.entries(table && typeof table === "object" ? (table as Record<string, unknown>) : {})
    .map(([k, v]) => [Number(k), Number(v)] as const)
    .filter(([k, v]) => Number.isInteger(k) && k > 0 && Number.isFinite(v))
    .sort((a, b) => a[0] - b[0]);
  if (steps.length === 0) return { exp, level: 0, maxLevel: 0, isMax: false, current: 0, span: 100, percentage: 0 };

  let level = 0;
  let floor = 0;
  for (const [l, need] of steps) {
    if (exp < need) {
      const span = need - floor;
      const current = exp - floor;
      return { exp, level, maxLevel: steps.at(-1)![0], isMax: false, current, span, percentage: Math.min(100, Math.floor((current / span) * 100)) };
    }
    level = l;
    floor = need;
  }
  return { exp, level, maxLevel: level, isMax: true, current: exp - floor, span: 0, percentage: 100 };
}

/** YYYY-MM-DD of `d` in Asia/Bangkok. */
export const bangkokDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

const prevDay = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** Consecutive active days ending today, or ending yesterday if today has no activity yet. */
export function streakFrom(days: Iterable<string>, today: string): number {
  const set = new Set(days);
  let day = set.has(today) ? today : prevDay(today);
  let n = 0;
  while (set.has(day)) {
    n++;
    day = prevDay(day);
  }
  return n;
}

/** Course answers: the submitted text is trimmed, then compared exactly (case-sensitive, no flag{} wrapper). */
export const isCorrectAnswer = (submitted: string, expected: string) => answerMatches(submitted, expected.trim());
