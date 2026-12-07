import { CalendarBlank, CaretLeft, CheckCircle, Flag, Timer, Trophy } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { CategoryLabel } from "@/components/ui/category";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { Countdown } from "@/features/play/countdown";
import { JoinForm } from "@/features/play/join-form";
import { eventStatus, typeLabel } from "@/features/play/lib";
import { TeamLobby } from "@/features/play/team-lobby";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "การแข่งขัน" };

export default async function EventPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const { data: e } = await api.events({ id }).get();
  if (!e) notFound();
  const s = eventStatus(e.phase);
  const canChangeTeam = e.joined && e.phase.registrationOpen && !e.phase.started;
  const needsTeam = e.type === "team" && !e.myTeamId;
  // The board (already playable here) is the only response carrying categories and my rank; skip it when the gate would refuse.
  const board = e.phase.started && ((e.joined && !needsTeam) || e.isAdmin) ? (await api.events({ id }).board.get()).data : null;
  const standing = board?.team ?? board?.me;

  return (
    <div className="flex flex-col gap-4">
      <Link href="/events" className="inline-flex min-h-10 items-center gap-1.5 self-start text-label text-ink-2 hover:text-ink">
        <CaretLeft size={16} aria-hidden />การแข่งขันทั้งหมด
      </Link>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-2.5">
            <div className="flex flex-wrap gap-2">
              <Badge tone={s.tone}>{s.label}</Badge>
              <Badge>{typeLabel[e.type]}</Badge>
              {e.type === "team" && <Badge>ทีมละไม่เกิน {e.teamSizeLimit} คน</Badge>}
              {e.joined && (
                <Badge tone="accent">
                  <CheckCircle size={14} weight="fill" aria-hidden />เข้าร่วมแล้ว
                </Badge>
              )}
            </div>
            <h1 className="font-display text-3xl font-bold sm:text-4xl">{e.name}</h1>
            <p className="flex items-center gap-2 text-ink-2 tabular-nums">
              <CalendarBlank size={18} aria-hidden className="shrink-0" />
              {formatDateTime(e.startedAt)} ถึง {formatDateTime(e.endedAt)}
            </p>
            {(e.joined || e.isAdmin) && (
              <div className="flex flex-wrap gap-2 pt-1.5">
                {(e.phase.started || e.isAdmin) && !needsTeam && (
                  <ButtonLink href={`/events/${e.id}/board`}>
                    <Flag size={18} aria-hidden />เปิดโจทย์
                  </ButtonLink>
                )}
                <ButtonLink href={`/events/${e.id}/scoreboard`} variant="secondary">
                  <Trophy size={18} aria-hidden />ตารางคะแนน
                </ButtonLink>
              </div>
            )}
          </div>

          {board && board.categories.length > 0 && (
            <section aria-labelledby="ev-cats" className="flex flex-col gap-2.5">
              <h2 id="ev-cats" className="text-lg font-semibold">หมวดโจทย์</h2>
              <ul className="flex flex-wrap gap-2">
                {board.categories.map((c) => (
                  <li key={c} className="inline-flex h-9 items-center rounded-control border border-line bg-surface px-3 text-label">
                    <CategoryLabel name={c} />
                  </li>
                ))}
              </ul>
            </section>
          )}

          {e.description && <p className="max-w-prose text-md leading-[1.8] whitespace-pre-line">{e.description}</p>}

          {!e.joined && (
            <Panel title="เข้าร่วมการแข่งขัน">
              {e.phase.registrationOpen ? (
                <div className="max-w-md">
                  <JoinForm eventId={e.id} eventName={e.name} />
                </div>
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
                <p className="px-5 py-5 text-label text-ink-2 sm:px-6">ใส่รหัสเข้าร่วมก่อน แล้วจึงสร้างหรือเข้าร่วมทีมได้</p>
              ) : (
                <TeamLobby event={e} canChange={canChangeTeam} />
              )}
            </Panel>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          {e.phase.running && (
            <section aria-labelledby="ev-now" className="flex flex-col gap-3.5 rounded-panel bg-accent-fill p-6 text-on-accent">
              <h2 id="ev-now" className="flex items-center gap-2 font-semibold">
                <Timer size={20} aria-hidden />เหลือเวลา
              </h2>
              <p role="timer" className="font-display text-4xl leading-tight font-bold tabular-nums">
                <Countdown startedAt={e.startedAt} endedAt={e.endedAt} />
              </p>
              {standing && (
                <dl className="flex gap-8 border-t border-on-accent-2/40 pt-3.5">
                  <div>
                    <dt className="text-sm text-on-accent-2">{board?.team ? `ทีม ${board.team.name} · อันดับ` : "อันดับ"}</dt>
                    <dd className="font-display text-2xl font-bold tabular-nums">{standing.rank}<span className="text-base font-normal text-on-accent-2">/{standing.of}</span></dd>
                  </div>
                  <div>
                    <dt className="text-sm text-on-accent-2">คะแนน</dt>
                    <dd className="font-display text-2xl font-bold tabular-nums">{formatNumber(standing.score)}</dd>
                  </div>
                </dl>
              )}
              <p className="border-t border-on-accent-2/40 pt-3.5 text-sm text-on-accent-2">จบ {formatDateTime(e.endedAt)}</p>
            </section>
          )}
          <Panel title="กำหนดการ">
            <dl className="-mt-1">
              <Row label="เปิดรับสมัคร" at={e.registerStartedAt} />
              <Row label="ปิดรับสมัคร" at={e.registerEndedAt} />
              <Row label="เริ่มแข่ง" at={e.startedAt} />
              <Row label="จบการแข่งขัน" at={e.endedAt} />
            </dl>
          </Panel>
        </div>
      </div>
    </div>
  );
}

function Row({ label, at }: { label: string; at: Date | string }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 border-t border-line py-1.5 first:border-t-0">
      <dt className="text-ink-2">{label}</dt>
      <dd className="text-right tabular-nums">{formatDateTime(at)}</dd>
    </div>
  );
}
