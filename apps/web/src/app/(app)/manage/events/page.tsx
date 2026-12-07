import type { Metadata } from "next";
import Link from "next/link";
import { CalendarBlank, CaretRight, UsersThree } from "@phosphor-icons/react/dist/ssr";
import { Badge, EmptyState, Panel } from "@/components/ui";
import { typeLabel } from "@/features/admin-events/utils";
import { serverApi } from "@/lib/api-server";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "การแข่งขันที่ร่วมจัด" };

/** Contributors (EventRole contributor) get a read-only view of their events' admin data. */
export default async function ManageEventsPage() {
  const { api } = await serverApi();
  const { data } = await api.admin.events.get({ query: { pageSize: 100 } });
  const items = data?.items ?? [];
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">การแข่งขันที่ร่วมจัด</h1>
        <p className="mt-1 text-ink-2">เปิดดูรายละเอียด โจทย์ และผู้เข้าแข่งขันของการแข่งขันที่คุณร่วมจัด</p>
      </div>
      <Panel flush>
        {items.length === 0 ? (
          <EmptyState icon={CalendarBlank} title="ยังไม่ได้เป็นผู้ร่วมจัดการแข่งขันใด" description="ผู้ดูแลระบบกำหนดบทบาทผู้ร่วมจัดให้ได้จากหน้าบทบาทของการแข่งขัน" />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/manage/events/${e.id}`}
                  className="flex min-h-15 items-center gap-3 px-4 py-3 transition-colors duration-120 ease-snap hover:bg-raised sm:px-6"
                >
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold break-words">{e.name}</span>
                      <Badge>
                        {e.type === "team" && <UsersThree size={14} aria-hidden />}
                        {typeLabel[e.type]}
                      </Badge>
                    </span>
                    <span className="mt-0.5 block text-sm text-ink-2">
                      เริ่ม {formatDateTime(e.startedAt)} · โจทย์ {e._count.eventChallenges} ข้อ
                    </span>
                  </span>
                  <CaretRight size={18} aria-hidden className="shrink-0 text-ink-2" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
