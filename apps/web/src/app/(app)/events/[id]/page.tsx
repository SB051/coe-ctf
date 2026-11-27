import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { JoinForm } from "@/features/play/join-form";
import { eventStatus, typeLabel } from "@/features/play/lib";
import { TeamLobby } from "@/features/play/team-lobby";
import { serverApi } from "@/lib/api-server";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "การแข่งขัน" };

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const { data: e } = await api.events({ id }).get();
  if (!e) notFound();
  const s = eventStatus(e.phase);
  const canChangeTeam = e.joined && e.phase.registrationOpen && !e.phase.started;
  const needsTeam = e.type === "team" && !e.myTeamId;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-semibold sm:text-2xl">{e.name}</h1>
          <div className="mt-2 flex flex-wrap gap-2">
            <Badge tone={s.tone}>{s.label}</Badge>
            <Badge>{typeLabel[e.type]}</Badge>
            {e.joined && <Badge tone="accent">เข้าร่วมแล้ว</Badge>}
          </div>
        </div>
        {(e.joined || e.isAdmin) && (
          <div className="flex flex-wrap gap-2">
            {(e.phase.started || e.isAdmin) && !needsTeam && <ButtonLink href={`/events/${e.id}/board`}>เปิดโจทย์</ButtonLink>}
            <ButtonLink href={`/events/${e.id}/scoreboard`} variant="secondary">ตารางคะแนน</ButtonLink>
          </div>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-6">
          {e.description && (
            <Panel title="รายละเอียด">
              <p className="max-w-prose whitespace-pre-line">{e.description}</p>
            </Panel>
          )}

          {!e.joined && (
            <Panel title="เข้าร่วมการแข่งขัน">
              {e.phase.registrationOpen ? (
                <JoinForm eventId={e.id} eventName={e.name} />
              ) : (
                <p className="text-ink-2">
                  ไม่อยู่ในช่วงรับสมัคร ({formatDateTime(e.registerStartedAt)} ถึง {formatDateTime(e.registerEndedAt)})
                </p>
              )}
            </Panel>
          )}

          {e.type === "team" && (
            <Panel
              title="ทีม"
              description={
                e.joined && needsTeam && !canChangeTeam
                  ? "คุณยังไม่มีทีม และช่วงจัดทีมปิดแล้ว ติดต่อผู้จัดงาน"
                  : e.phase.started
                    ? "การแข่งขันเริ่มแล้ว สมาชิกทีมถูกล็อก"
                    : `จัดทีมได้จนถึง ${formatDateTime(e.registerEndedAt < e.startedAt ? e.registerEndedAt : e.startedAt)}`
              }
              flush
            >
              {!e.joined && !e.isAdmin ? (
                <p className="px-4 py-4 text-sm text-ink-2 sm:px-5">ใส่รหัสเข้าร่วมก่อน แล้วจึงสร้างหรือเข้าร่วมทีมได้</p>
              ) : (
                <TeamLobby event={e} canChange={canChangeTeam} />
              )}
            </Panel>
          )}
        </div>

        <Panel title="กำหนดการ">
          <dl className="flex flex-col gap-3 text-sm">
            <Row label="รับสมัคร" from={e.registerStartedAt} to={e.registerEndedAt} />
            <Row label="แข่งขัน" from={e.startedAt} to={e.endedAt} />
          </dl>
          {e.type === "solo" || <p className="mt-4 text-sm text-ink-2">ทีมละไม่เกิน {e.teamSizeLimit} คน</p>}
        </Panel>
      </div>
    </div>
  );
}

function Row({ label, from, to }: { label: string; from: Date | string; to: Date | string }) {
  return (
    <div>
      <dt className="font-medium">{label}</dt>
      <dd className="text-ink-2">
        {formatDateTime(from)} ถึง {formatDateTime(to)}
      </dd>
    </div>
  );
}
