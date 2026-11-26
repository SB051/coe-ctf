"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/cn";

const tabs = [
  ["", "ตั้งค่า"],
  ["/challenges", "โจทย์และคะแนน"],
  ["/roles", "บทบาท"],
  ["/teams", "ทีม"],
  ["/competitors", "ผู้เข้าแข่งขัน"],
  ["/ledger", "ตารางคะแนน"],
] as const;

/** Sub-navigation of one event's admin pages (link-based, keeps state in the URL). */
export function EventNav({ eventId, teamEvent }: { eventId: string; teamEvent: boolean }) {
  const pathname = usePathname();
  const base = `/admin/events/${eventId}`;
  return (
    <nav aria-label="เมนูการแข่งขัน" className="mb-6 flex gap-1 overflow-x-auto border-b border-line">
      {tabs
        .filter(([p]) => teamEvent || p !== "/teams")
        .map(([p, label]) => {
          const href = base + p;
          const active = pathname === href;
          return (
            <Link
              key={p}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "-mb-px flex h-11 shrink-0 items-center border-b-2 px-3 text-sm font-medium transition-colors duration-[120ms]",
                active ? "border-ink text-ink" : "border-transparent text-ink-2 hover:text-ink",
              )}
            >
              {label}
            </Link>
          );
        })}
    </nav>
  );
}
