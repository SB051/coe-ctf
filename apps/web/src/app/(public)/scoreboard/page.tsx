import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { eventStatus, typeLabel } from "@/features/play/lib";
import { serverApi } from "@/lib/api-server";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "ตารางคะแนน" };

/** Public list of published events with a scoreboard (legacy /events/dashboards). */
export default async function PublicScoreboards() {
  const { api } = await serverApi();
  const events = (await api.public.events.get()).data ?? [];
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6 lg:px-8">
      <h1 className="font-display text-xl font-semibold sm:text-2xl">ตารางคะแนน</h1>
      <Panel flush>
        {events.length === 0 ? (
          <EmptyState title="ยังไม่มีการแข่งขันที่เปิดเผยตารางคะแนน" description="ตารางคะแนนจะแสดงที่นี่เมื่อผู้จัดเผยแพร่การแข่งขัน" />
        ) : (
          <ul className="divide-y divide-line">
            {events.map((e) => {
              const s = eventStatus(e.phase);
              return (
                <li key={e.id}>
                  <Link href={`/scoreboard/${e.id}`} className="flex flex-wrap items-center gap-3 px-4 py-4 hover:bg-paper/60 sm:px-5">
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium">{e.name}</span>
                      <span className="text-sm text-ink-2">แข่ง {formatDateTime(e.startedAt)} ถึง {formatDateTime(e.endedAt)}</span>
                    </span>
                    <Badge>{typeLabel[e.type]}</Badge>
                    <Badge tone={s.tone}>{s.label}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
