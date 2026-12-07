"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { pillClass } from "@/components/ui";
import { formatNumber } from "@/lib/format";

type Counts = { eventChallenges: number; roles: number; teams: number; competitors: number };

const tabs: ReadonlyArray<readonly [string, string, keyof Counts | null]> = [
  ["", "ตั้งค่า", null],
  ["/challenges", "โจทย์และคะแนน", "eventChallenges"],
  ["/roles", "บทบาท", "roles"],
  ["/teams", "ทีม", "teams"],
  ["/competitors", "ผู้เข้าแข่งขัน", "roles"], // the page lists every active role
  ["/ledger", "ตารางคะแนน", null],
];

/** Sub-navigation of one event's admin pages: pill links (same look as Tabs), state stays in the URL. */
export function EventNav({ eventId, teamEvent, counts }: { eventId: string; teamEvent: boolean; counts: Counts }) {
  const pathname = usePathname();
  const base = `/admin/events/${eventId}`;
  return (
    <nav aria-label="เมนูการแข่งขัน" className="mb-6 flex flex-wrap gap-1.5">
      {tabs
        .filter(([p]) => teamEvent || p !== "/teams")
        .map(([p, label, key]) => {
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
              {key && <span className="tabular-nums">{formatNumber(counts[key])}</span>}
            </Link>
          );
        })}
    </nav>
  );
}
