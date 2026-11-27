"use client";
import { useNow } from "./hooks";
import { countdown } from "./lib";

/** Time left to the end (or to the start, before it begins). Browser clock against server UTC instants. */
export function Countdown({ startedAt, endedAt }: { startedAt: Date | string; endedAt: Date | string }) {
  const now = useNow();
  if (now === null) return <span className="text-ink-2">--:--:--</span>;
  const start = new Date(startedAt).getTime();
  if (now < start) return <span><span className="text-base font-normal text-ink-2">เริ่มใน </span>{countdown(start - now)}</span>;
  const left = countdown(new Date(endedAt).getTime() - now);
  return left ? <span>{left}</span> : <span className="text-danger">หมดเวลา</span>;
}
