/** Pure helpers for admin list pages (tested in list-query.test.ts). */

export type ListParams = Record<string, string | undefined>;

/** First value of a Next searchParams entry. */
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Same list, another page: keeps every filter (legacy pagination dropped `status`, PAG-R3). */
export function pageHref(base: string, params: ListParams, page: number) {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v && k !== "page") q.set(k, v);
  if (page > 1) q.set("page", String(page));
  const s = q.toString();
  return s ? `${base}?${s}` : base;
}

export const pageCount = (total: number, pageSize: number) => Math.max(1, Math.ceil(total / pageSize));

/** Thai message from an Eden error ({ status, value: { error: { message } } }). */
export function apiMessage(error: unknown, fallback = "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง") {
  const v = (error as { value?: { error?: { message?: string } } } | null)?.value;
  return v?.error?.message || fallback;
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(2)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export const hardLevelLabel: Record<string, string> = { easy: "ง่าย", medium: "ปานกลาง", hard: "ยาก" };
