import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { JoinForm } from "@/features/play/join-form";
import { eventStatus, typeLabel } from "@/features/play/lib";
import type { EventListItem } from "@/features/play/types";
import { serverApi } from "@/lib/api-server";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "การแข่งขัน" };

export default async function EventsPage() {
  const { api } = await serverApi();
  const { data } = await api.events.get();
  const events = data ?? [];
  const mine = events.filter((e) => e.joined);
  const open = events.filter((e) => !e.joined);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-xl font-semibold sm:text-2xl">การแข่งขัน</h1>
        <p className="mt-1 text-ink-2">เข้าร่วมด้วยรหัสจากผู้จัดงาน แล้วเริ่มทำโจทย์เมื่อถึงเวลาแข่ง</p>
      </div>

      <Panel title="การแข่งขันของฉัน" flush>
        {mine.length === 0 ? (
          <EmptyState title="ยังไม่ได้เข้าร่วมการแข่งขัน" description="เลือกการแข่งขันที่เปิดรับสมัครด้านล่าง แล้วใส่รหัสเข้าร่วม" />
        ) : (
          <ul className="divide-y divide-line">
            {mine.map((e) => (
              <EventRow key={e.id} e={e}>
                <div className="flex flex-wrap gap-2">
                  {e.phase.started && <ButtonLink href={`/events/${e.id}/board`} size="sm">เปิดโจทย์</ButtonLink>}
                  <ButtonLink href={`/events/${e.id}/scoreboard`} size="sm" variant="secondary">ตารางคะแนน</ButtonLink>
                  {e.type === "team" && !e.phase.started && <ButtonLink href={`/events/${e.id}`} size="sm" variant="secondary">จัดการทีม</ButtonLink>}
                </div>
              </EventRow>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="เปิดรับสมัคร" flush>
        {open.length === 0 ? (
          <EmptyState title="ยังไม่มีการแข่งขันที่เปิดรับสมัคร" description="กลับมาดูอีกครั้งเมื่อผู้จัดประกาศการแข่งขันรอบใหม่" />
        ) : (
          <ul className="divide-y divide-line">
            {open.map((e) => (
              <EventRow key={e.id} e={e}>
                {e.phase.registrationOpen ? (
                  <JoinForm eventId={e.id} eventName={e.name} />
                ) : (
                  <p className="text-sm text-ink-2">เปิดรับสมัคร {formatDateTime(e.registerStartedAt)}</p>
                )}
              </EventRow>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  );
}

function EventRow({ e, children }: { e: EventListItem; children: React.ReactNode }) {
  const s = eventStatus(e.phase);
  return (
    <li className="grid gap-3 px-4 py-4 sm:px-5 md:grid-cols-[1fr_auto] md:items-center">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Link href={`/events/${e.id}`} className="font-medium hover:underline">{e.name}</Link>
          <Badge tone={s.tone}>{s.label}</Badge>
          <Badge>{typeLabel[e.type]}</Badge>
        </div>
        <p className="mt-1 text-sm text-ink-2">
          แข่ง {formatDateTime(e.startedAt)} ถึง {formatDateTime(e.endedAt)}
        </p>
      </div>
      <div>{children}</div>
    </li>
  );
}
