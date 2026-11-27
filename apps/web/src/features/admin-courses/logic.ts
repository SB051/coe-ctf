/** Pure helpers for the admin course pages (tested with bun test). */

/** Move one item from index `from` to index `to`, returning a new array. Out-of-range moves are no-ops. */
export function moveItem<T>(xs: T[], from: number, to: number): T[] {
  if (from === to || from < 0 || to < 0 || from >= xs.length || to >= xs.length) return xs;
  const next = [...xs];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item as T);
  return next;
}

/** Thai message from an Eden error ({ value: { error: { message } } }) or a fallback. */
export function errorMessage(error: unknown, fallback = "บันทึกไม่สำเร็จ ลองใหม่อีกครั้ง"): string {
  const msg = (error as { value?: { error?: { message?: unknown } } } | null)?.value?.error?.message;
  return typeof msg === "string" ? msg : fallback;
}

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Client-side precheck; the API checks the real bytes again. */
export function imageProblem(file: File | null | undefined): string | null {
  if (!file || file.size === 0) return null;
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) return "อนุญาตเฉพาะรูปภาพ PNG, JPEG หรือ WebP";
  if (file.size > MAX_IMAGE_BYTES) return "รูปภาพต้องมีขนาดไม่เกิน 5 MB";
  return null;
}

/** First problem in a level table, or null. Index i is the EXP needed to reach level i+1. */
export function thresholdProblem(xs: number[]): string | null {
  if (!xs.length) return "ต้องมีอย่างน้อย 1 ระดับ";
  for (const [i, x] of xs.entries()) {
    if (!Number.isInteger(x) || x <= 0) return `ระดับ ${i + 1}: EXP ต้องเป็นจำนวนเต็มมากกว่า 0`;
    if (i > 0 && x <= xs[i - 1]!) return `ระดับ ${i + 1}: EXP ต้องมากกว่าระดับ ${i} (${xs[i - 1]})`;
  }
  return null;
}
