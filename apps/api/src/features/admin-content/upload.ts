import { ApiError } from "../../lib/errors";

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const CHALLENGE_FILE_MAX_BYTES = 50 * 1024 * 1024;

/** Detect png/jpeg/webp/gif from the first bytes. The client's Content-Type and file name are ignored. */
export function sniffImage(b: Uint8Array): "image/png" | "image/jpeg" | "image/webp" | "image/gif" | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...b.subarray(from, to));
  if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((x, i) => b[i] === x)) return "image/png";
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length >= 12 && ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (b.length >= 6 && (ascii(0, 6) === "GIF87a" || ascii(0, 6) === "GIF89a")) return "image/gif";
  return null;
}

const tooLarge = (mb: number, what: string) => new ApiError(413, "FILE_TOO_LARGE", `${what}ต้องมีขนาดไม่เกิน ${mb} MB`);

/** Validated image bytes + the sniffed MIME type, or 413/415. */
export async function readImage(file: File) {
  if (file.size > IMAGE_MAX_BYTES) throw tooLarge(5, "รูปภาพ");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffImage(bytes);
  if (!type) throw new ApiError(415, "UNSUPPORTED_FILE_TYPE", "อนุญาตเฉพาะรูปภาพ PNG, JPEG, WebP หรือ GIF");
  return { bytes, type };
}

/** Challenge files may be anything; they are always stored and served as opaque downloads. */
export function checkChallengeFile(file: File) {
  if (file.size > CHALLENGE_FILE_MAX_BYTES) throw tooLarge(50, `ไฟล์ ${file.name} `);
  if (file.size === 0) throw new ApiError(422, "EMPTY_FILE", `ไฟล์ ${file.name} ว่างเปล่า เลือกไฟล์ใหม่`);
}
