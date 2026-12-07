import { CalendarBlank, CaretRight, CheckCircle, Flag, Trophy, UsersThree } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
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
    <div className="flex flex-col gap-7">
      <div>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">การแข่งขัน</h1>
        <p className="mt-0.5 text-ink-2">เข้าร่วมด้วยรหัสจากผู้จัดงาน แล้วเริ่มทำโจทย์เมื่อถึงเวลาแข่ง</p>
      </div>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">การแข่งขันของฉัน</h2>
        {mine.length === 0 ? (
          <Panel>
            <EmptyState icon={Flag} title="ยังไม่ได้เข้าร่วมการแข่งขัน" description="เลือกการแข่งขันที่เปิดรับสมัครด้านล่าง แล้วใส่รหัสเข้าร่วม" />
          </Panel>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22.5rem),1fr))] gap-4">
            {mine.map((e) => (
              <EventCard key={e.id} e={e}>
                <div className="flex flex-wrap gap-2">
                  {e.phase.started && (
                    <ButtonLink href={`/events/${e.id}/board`} size="sm">
                      <Flag size={16} aria-hidden />เปิดโจทย์
                    </ButtonLink>
                  )}
                  <ButtonLink href={`/events/${e.id}/scoreboard`} size="sm" variant="secondary">
                    <Trophy size={16} aria-hidden />ตารางคะแนน
                  </ButtonLink>
                  {e.type === "team" && !e.phase.started ? (
                    <ButtonLink href={`/events/${e.id}`} size="sm" variant="secondary">จัดการทีม</ButtonLink>
                  ) : (
                    <Details id={e.id} />
                  )}
                </div>
              </EventCard>
            ))}
          </ul>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl font-semibold">เปิดรับสมัคร</h2>
        {open.length === 0 ? (
          <Panel>
            <EmptyState icon={CalendarBlank} title="ยังไม่มีการแข่งขันที่เปิดรับสมัคร" description="กลับมาดูอีกครั้งเมื่อผู้จัดประกาศการแข่งขันรอบใหม่" />
          </Panel>
        ) : (
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,22.5rem),1fr))] gap-4">
            {open.map((e) => (
              <EventCard key={e.id} e={e}>
                {e.phase.registrationOpen ? (
                  <JoinForm eventId={e.id} eventName={e.name} />
                ) : (
                  <p className="text-label text-ink-2">เปิดรับสมัคร {formatDateTime(e.registerStartedAt)}</p>
                )}
                <div>
                  <Details id={e.id} />
                </div>
              </EventCard>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function Details({ id }: { id: string }) {
  return (
    <ButtonLink href={`/events/${id}`} size="sm" variant="ghost">
      ดูรายละเอียด<CaretRight size={16} aria-hidden />
    </ButtonLink>
  );
}

function EventCard({ e, children }: { e: EventListItem; children: React.ReactNode }) {
  const s = eventStatus(e.phase);
  return (
    <li className="flex min-w-0 flex-col gap-2.5 rounded-panel border border-line bg-surface px-5 py-5 sm:px-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone={s.tone}>{s.label}</Badge>
        {e.joined && (
          <span className="inline-flex items-center gap-1 text-sm font-semibold text-accent">
            <CheckCircle size={16} weight="fill" aria-hidden />เข้าร่วมแล้ว
          </span>
        )}
      </div>
      <h3 className="font-display text-xl font-bold">{e.name}</h3>
      <div className="flex flex-col gap-0.5 text-label text-ink-2">
        <span className="flex items-center gap-2 tabular-nums">
          <CalendarBlank size={16} aria-hidden className="shrink-0" />
          {formatDateTime(e.startedAt)} ถึง {formatDateTime(e.endedAt)}
        </span>
        <span className="flex items-center gap-2">
          <UsersThree size={16} aria-hidden className="shrink-0" />
          {typeLabel[e.type]}
        </span>
      </div>
      <div className="mt-auto flex flex-col gap-3 pt-1.5">{children}</div>
    </li>
  );
}
