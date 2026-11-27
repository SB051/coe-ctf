const dateTime = new Intl.DateTimeFormat("th-TH", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Bangkok" });
const number = new Intl.NumberFormat("th-TH");

/** 26 พ.ย. 2569 14:00 (Buddhist year, Bangkok time) */
export const formatDateTime = (d: Date | string | number) => dateTime.format(new Date(d));
export const formatNumber = (n: number) => number.format(n);

/** Position of [start, end) inside a time window as CSS percentages, clipped; null when outside. */
export function spanPercent(start: number, end: number, win: { from: number; to: number }) {
  const span = win.to - win.from || 1;
  const a = Math.max(start, win.from);
  const b = Math.min(end, win.to);
  if (b <= a) return null;
  return { left: ((a - win.from) / span) * 100, width: ((b - a) / span) * 100 };
}
