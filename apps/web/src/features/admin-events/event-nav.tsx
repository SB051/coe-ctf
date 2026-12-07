"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { pillClass } from "@/components/ui";

const tabs = [
  ["", "ตั้งค่า"],
  ["/challenges", "โจทย์และคะแนน"],
  ["/roles", "บทบาท"],
  ["/teams", "ทีม"],
  ["/competitors", "ผู้เข้าแข่งขัน"],
  ["/ledger", "ตารางคะแนน"],
] as const;

/** Sub-navigation of one event's admin pages: pill links (same look as Tabs), state stays in the URL. */
export function EventNav({ eventId, teamEvent }: { eventId: string; teamEvent: boolean }) {
  const pathname = usePathname();
  const base = `/admin/events/${eventId}`;
  return (
    <nav aria-label="เมนูการแข่งขัน" className="mb-6 flex flex-wrap gap-1.5">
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
              className={pillClass(active)}
            >
              {label}
            </Link>
          );
        })}
    </nav>
  );
}
