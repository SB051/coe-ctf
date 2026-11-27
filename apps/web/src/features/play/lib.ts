// Pure helpers for the play slice (tested with bun test, no React).

export const typeLabel = { solo: "แข่งเดี่ยว", team: "แข่งเป็นทีม" } as const;
export const levelLabel = { easy: "ง่าย", medium: "ปานกลาง", hard: "ยาก" } as const;
// Difficulty as rising weight in greys/ink, not traffic-light colours.
export const levelTone = { easy: "neutral", medium: "outline", hard: "inverse" } as const;

/** Error body from the API contract, or a generic Thai fallback. */
export function errorMessage(error: unknown): string {
  const v = (error as { value?: { error?: { message?: string } } } | null)?.value;
  return v?.error?.message ?? "ระบบขัดข้อง ลองใหม่อีกครั้ง";
}
export function errorCode(error: unknown): string | undefined {
  return (error as { value?: { error?: { code?: string } } } | null)?.value?.error?.code;
}

/** 2 วัน 03:04:05 / 03:04:05; null once the time has passed. */
export function countdown(ms: number): string | null {
  if (ms < 0) return null;
  const s = Math.floor(ms / 1000);
  const d = Math.floor(s / 86400);
  const hms = [Math.floor((s % 86400) / 3600), Math.floor((s % 3600) / 60), s % 60].map((n) => String(n).padStart(2, "0")).join(":");
  return d > 0 ? `${d} วัน ${hms}` : hms;
}

type Phase = { registrationOpen: boolean; started: boolean; running: boolean; ended: boolean };
/** One short status for an event, used by lists and badges. */
export function eventStatus(p: Phase): { label: string; tone: "strong" | "accent" | "neutral" | "outline" } {
  if (p.running) return { label: "กำลังแข่ง", tone: "strong" };
  if (p.ended) return { label: "จบแล้ว", tone: "neutral" };
  if (p.registrationOpen) return { label: "เปิดรับสมัคร", tone: "accent" };
  return { label: "เร็ว ๆ นี้", tone: "outline" };
}

/** Group challenges by their category, keeping the API order; index = stable category position. */
export function byCategory<T extends { category: string }>(categories: string[], items: T[]) {
  return categories.map((name, index) => ({ name, index, items: items.filter((i) => i.category === name) })).filter((g) => g.items.length > 0);
}

export const fileSize = (bytes: number) => (bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1048576).toFixed(1)} MB`);
export const signed = (n: number) => (n > 0 ? `+${n}` : String(n));
