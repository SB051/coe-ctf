import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Eye } from "@phosphor-icons/react/dist/ssr";
import { Badge, ButtonLink, Panel, Stat } from "@/components/ui";
import { ChallengesPanel } from "@/features/admin-events/challenges-panel";
import { EventForm } from "@/features/admin-events/event-form";
import { RolesPanel } from "@/features/admin-events/roles-panel";
import { CompetitorsTable, LedgerTable, TeamsTable } from "@/features/admin-events/sections";
import { getEvent } from "@/features/admin-events/server";
import { typeLabel } from "@/features/admin-events/utils";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "ข้อมูลการแข่งขัน (อ่านอย่างเดียว)" };

/** Read-only view for contributors; the API refuses every write for them. */
export default async function ManageEventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const event = await getEvent(id);
  const { api } = await serverApi();
  const ev = api.admin.events({ id });
  const [challenges, roles, competitors, teams, ledger] = await Promise.all([
    ev.challenges.get(),
    ev.roles.get(),
    ev.competitors.get(),
    ev.teams.get({ query: {} }),
    ev.transactions.get({ query: {} }),
  ]);
  const roleRows = roles.data ?? [];
  // Contributors are not "joined" in the player API, so /events/:id is 404 outside the publish window.
  const now = new Date();
  const published = new Date(event.publishStartedAt) <= now && now <= new Date(event.publishEndedAt);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <Link
              href="/manage/events"
              className="inline-flex min-h-10 items-center gap-1.5 text-label text-ink-2 transition-colors duration-120 ease-snap hover:text-ink"
            >
              <ArrowLeft size={16} aria-hidden /> การแข่งขันที่ร่วมจัด
            </Link>
            <Badge tone="accent">ผู้ร่วมจัด</Badge>
            <Badge>{typeLabel[event.type]}</Badge>
          </div>
          <h1 className="font-display text-3xl font-bold break-words sm:text-4xl">{event.name}</h1>
          <p className="mt-0.5 text-ink-2">คุณเป็นผู้ร่วมจัดการแข่งขันนี้ ดูข้อมูลได้แต่แก้ไขไม่ได้</p>
        </div>
        {published && (
          <ButtonLink href={`/events/${id}`} variant="secondary">
            <Eye size={20} aria-hidden /> ดูหน้าการแข่งขัน
          </ButtonLink>
        )}
      </div>

      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,200px),1fr))] gap-3">
        <Stat label="ผู้เข้าแข่งขัน">{formatNumber(competitors.data?.length ?? 0)}</Stat>
        <Stat label="โจทย์">{formatNumber(challenges.data?.length ?? 0)}</Stat>
        <Stat label="เริ่มแข่ง" sub={`จบ ${formatDateTime(event.endedAt)}`} small>{formatDateTime(event.startedAt)}</Stat>
        <Stat label="ผู้ร่วมจัด">{formatNumber(roleRows.filter((r) => r.role === "contributor").length)}</Stat>
      </dl>

      <EventForm event={event} readOnly />
      <ChallengesPanel eventId={id} rows={challenges.data ?? []} readOnly />
      <RolesPanel eventId={id} rows={roleRows} readOnly />
      <CompetitorsTable rows={competitors.data ?? []} teamEvent={event.type === "team"} />
      {event.type === "team" && (
        <Panel title="ทีม" flush>
          <TeamsTable rows={teams.data?.items ?? []} linkable={false} />
        </Panel>
      )}
      <Panel title="รายการคะแนนล่าสุด" description="20 รายการล่าสุด ไม่แสดงคำตอบที่ส่ง" flush>
        <LedgerTable eventId={id} rows={ledger.data?.items ?? []} readOnly />
      </Panel>
    </div>
  );
}
