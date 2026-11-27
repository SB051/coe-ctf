import type { Metadata } from "next";
import Link from "next/link";
import { EmptyState, Panel } from "@/components/ui";
import { serverApi } from "@/lib/api-server";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "การแข่งขันที่ร่วมจัด" };

/** Contributors (EventRole contributor) get a read-only view of their events' admin data. */
export default async function ManageEventsPage() {
  const { api } = await serverApi();
  const { data } = await api.admin.events.get({ query: { pageSize: 100 } });
  const items = data?.items ?? [];
  return (
    <div className="mx-auto w-full max-w-6xl">
      <h1 className="mb-6 font-display text-xl font-semibold sm:text-2xl">การแข่งขันที่ร่วมจัด</h1>
      <Panel flush>
        {items.length === 0 ? (
          <EmptyState title="ยังไม่ได้เป็นผู้ร่วมจัดการแข่งขันใด" description="ผู้ดูแลระบบกำหนดบทบาทผู้ร่วมจัดให้ได้จากหน้าบทบาทของการแข่งขัน" />
        ) : (
          <ul className="divide-y divide-line">
            {items.map((e) => (
              <li key={e.id}>
                <Link href={`/manage/events/${e.id}`} className="flex min-h-11 flex-wrap items-center justify-between gap-2 px-4 py-3 hover:bg-raised sm:px-5">
                  <span className="font-medium">{e.name}</span>
                  <span className="text-sm text-ink-2">{formatDateTime(e.startedAt)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}
