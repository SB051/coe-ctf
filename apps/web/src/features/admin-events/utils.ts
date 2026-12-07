import type { api } from "@/lib/api";

// ---------- types inferred from the Eden client ----------
type Data<F> = F extends (...args: never[]) => Promise<{ data: infer X }> ? NonNullable<X> : never;
type EventApi = ReturnType<typeof api.admin.events>;
export type EventRow = Data<EventApi["get"]>;
export type EventChallengeRow = Data<EventApi["challenges"]["get"]>[number];
export type RoleRow = Data<EventApi["roles"]["get"]>[number];
export type CompetitorRow = Data<EventApi["competitors"]["get"]>[number];
export type TeamRow = Data<EventApi["teams"]["get"]>["items"][number];
export type TxRow = Data<EventApi["transactions"]["get"]>["items"][number];
export type UserOption = Data<typeof api.admin.events.users.get>[number];

// ---------- dates: inputs are Bangkok wall-clock time (UTC+7, no DST) ----------
const H = 3600_000;
const BKK = 7 * H;

/** Date -> value for <input type="datetime-local"> in Bangkok time. */
export const toInput = (d: Date | string) => new Date(new Date(d).getTime() + BKK).toISOString().slice(0, 16);
/** <input type="datetime-local"> value (Bangkok) -> Date. */
export const fromInput = (s: string) => new Date(`${s}:00+07:00`);

/** Spec T-43 (legacy R-41): publish today..+7d, register now..+30min, competition today..tomorrow. */
export function defaultEventDates(now = new Date()) {
  const minute = fromInput(toInput(now));
  const today = fromInput(`${toInput(now).slice(0, 10)}T00:00`);
  const at = (base: Date, ms: number) => new Date(base.getTime() + ms);
  return {
    publishStartedAt: today,
    publishEndedAt: at(today, 7 * 24 * H),
    registerStartedAt: minute,
    registerEndedAt: at(minute, 30 * 60_000),
    startedAt: today,
    endedAt: at(today, 24 * H),
  };
}
export const dateFields = ["publishStartedAt", "publishEndedAt", "registerStartedAt", "registerEndedAt", "startedAt", "endedAt"] as const;

// ---------- API errors ----------
export type ApiProblem = { message: string; code?: string; fields: Record<string, string>; index?: number };

/** Read our `{ error: { code, message, details: { fields, index } } }` contract out of an Eden error. */
export function problemOf(error: { value: unknown } | null | undefined): ApiProblem {
  const e = (error?.value as { error?: { code?: string; message?: string; details?: { fields?: Record<string, string>; index?: number } } })?.error;
  return {
    message: e?.message ?? "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง",
    code: e?.code,
    fields: e?.details?.fields ?? {},
    index: e?.details?.index,
  };
}

// ---------- labels ----------
export const txStatusLabel = { first_blood: "First blood", success: "สำเร็จ", fail: "ตอบผิด", hint: "คำใบ้" } as const;
export const roleLabel = { competitor: "ผู้แข่งขัน", contributor: "ผู้ร่วมจัด" } as const;
export const typeLabel = { solo: "เดี่ยว", team: "ทีม" } as const;
export const userLabel = (u: { name: string; firstName: string; lastName: string; username: string | null }) =>
  u.name || `${u.firstName} ${u.lastName}`.trim() || u.username || "-";

/** Live / registration / ended phase of an event at `now` (ms), for `eventStatus` in play/lib. */
export function eventPhase(e: { startedAt: Date | string; endedAt: Date | string; registerStartedAt: Date | string; registerEndedAt: Date | string }, now: number) {
  const t = (d: Date | string) => new Date(d).getTime();
  return {
    registrationOpen: t(e.registerStartedAt) <= now && now < t(e.registerEndedAt),
    started: t(e.startedAt) <= now,
    running: t(e.startedAt) <= now && now < t(e.endedAt),
    ended: t(e.endedAt) <= now,
  };
}

/** One letter for the avatar square; skips Thai leading vowels (เ แ โ ใ ไ) so "เจ" shows "จ". */
export const initial = (label: string) => Array.from(label.replace(/^[เ-ไ]/, ""))[0] ?? "?";

