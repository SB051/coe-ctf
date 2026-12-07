"use client";
import { useNow } from "./hooks";
import { countdown } from "./lib";

/**
 * Time left to the end (or to the start, before it begins). Browser clock against server UTC instants.
 * Inherits its colour so it reads on both surfaces and the blue countdown block.
 */
export function Countdown({ startedAt, endedAt }: { startedAt: Date | string; endedAt: Date | string }) {
  const now = useNow();
  if (now === null) return <span>--:--:--</span>;
  const start = new Date(startedAt).getTime();
  if (now < start) return <span><span className="font-sans text-sm font-normal">เริ่มใน </span>{countdown(start - now)}</span>;
  const left = countdown(new Date(endedAt).getTime() - now);
  return left ? <span>{left}</span> : <span>หมดเวลา</span>;
}
