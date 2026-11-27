import { Elysia } from "elysia";

/**
 * Error contract for every endpoint:
 *   HTTP 4xx/5xx with body { error: { code: string; message: string; details?: unknown } }
 * `code` is a stable SCREAMING_SNAKE id the web app can branch on; `message` is Thai, user-facing.
 */
export type ApiErrorBody = { error: { code: string; message: string; details?: unknown } };

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export const notFound = (what = "ข้อมูล") => new ApiError(404, "NOT_FOUND", `ไม่พบ${what}`);
export const forbidden = (msg = "คุณไม่มีสิทธิ์ทำรายการนี้") => new ApiError(403, "FORBIDDEN", msg);
export const conflict = (code: string, msg: string) => new ApiError(409, code, msg);
/** Owner decision: a contributor of an event can never compete in that same event. */
export const contributorCannotCompete = () =>
  new ApiError(403, "CONTRIBUTOR_CANNOT_COMPETE", "คุณเป็นผู้ร่วมจัดการแข่งขันนี้ จึงเข้าร่วมแข่งขันหรือเข้าทีมในงานนี้ไม่ได้");

const body = (code: string, message: string, details?: unknown): ApiErrorBody => ({
  error: { code, message, ...(details === undefined ? {} : { details }) },
});

export const errorHandler = new Elysia({ name: "error-handler" })
  .onError({ as: "global" }, ({ code, error, set }) => {
    // instanceof, not Elysia's `.error()` code registry: the registry is not visible to errors
    // thrown inside macros of plugins that do not .use() this instance.
    if (error instanceof ApiError) {
      set.status = error.status;
      return body(error.code, error.message, error.details);
    }
    switch (code) {
      case "VALIDATION":
        set.status = 422;
        return body("VALIDATION", "ข้อมูลไม่ถูกต้อง ตรวจสอบช่องที่ไฮไลต์", error.all);
      case "NOT_FOUND":
        set.status = 404;
        return body("NOT_FOUND", "ไม่พบหน้าที่ต้องการ");
      case "PARSE":
        set.status = 400;
        return body("BAD_REQUEST", "รูปแบบคำขอไม่ถูกต้อง");
      default:
        console.error(error);
        set.status = 500;
        return body("INTERNAL", "ระบบขัดข้อง ลองใหม่อีกครั้ง");
    }
  });
