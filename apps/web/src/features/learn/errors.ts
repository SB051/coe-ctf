/** Thai message from an Eden error (`{ status, value: { error: { message } } }`). */
export function apiMessage(error: unknown, fallback = "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง"): string {
  const value = (error as { value?: { error?: { message?: unknown } } } | null)?.value;
  return typeof value?.error?.message === "string" ? value.error.message : fallback;
}
