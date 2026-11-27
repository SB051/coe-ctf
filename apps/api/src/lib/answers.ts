import { createHash, timingSafeEqual } from "node:crypto";
import type { AnswerType } from "@coe-ctf/db";

const digest = (s: string) => createHash("sha256").update(s, "utf8").digest();

/**
 * Exact, case-sensitive match after trimming surrounding whitespace from the submission
 * (PO decision; overrides legacy R-23 / CH-R3). Constant time over sha256 digests so neither
 * content nor length leaks through timing.
 */
export function answerMatches(submitted: string, expected: string) {
  return timingSafeEqual(digest(submitted.trim()), digest(expected));
}

/**
 * The one flag check, used by play (submit) and admin-content (preview check).
 * flag -> `${flagPrefix}{${answer}}`, plaintext -> answer as stored.
 */
export function isCorrectAnswer(c: { answer: string; answerType: AnswerType }, submitted: string, flagPrefix = "flag") {
  return answerMatches(submitted, c.answerType === "flag" ? `${flagPrefix}{${c.answer}}` : c.answer);
}
