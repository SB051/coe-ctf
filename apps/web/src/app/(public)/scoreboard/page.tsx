import { ListNumbers } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { eventStatus, typeLabel } from "@/features/play/lib";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "ตารางคะแนน" };

/** Public list of published events with a scoreboard (legacy /events/dashboards). */
export default async function PublicScoreboards() {
  const { api } = await serverApi();
  const events = (await api.public.events.get()).data ?? [];
  return (
    <div className="flex flex-col gap-6 pt-7 pb-16">
      <div>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">ตารางคะแนน</h1>
        <p className="mt-0.5 text-ink-2">ดูได้โดยไม่ต้องเข้าสู่ระบบ</p>
      </div>
      {events.length === 0 ? (
        <Panel>
          <EmptyState icon={ListNumbers} title="ยังไม่มีการแข่งขันที่เปิดเผยตารางคะแนน" description="ตารางคะแนนจะแสดงที่นี่เมื่อผู้จัดเผยแพร่การแข่งขัน" />
        </Panel>
      ) : (
        <ul className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,380px),1fr))]">
          {events.map((e) => {
            const s = eventStatus(e.phase);
            return (
              <li key={e.id} className="flex min-w-0 flex-col gap-3 rounded-panel border border-line bg-surface p-5 sm:p-6">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={s.tone}>{s.label}</Badge>
                  <Badge>{typeLabel[e.type]}</Badge>
                  <span className="text-label text-ink-2 tabular-nums">
                    {formatNumber(e.teamCount)} {e.type === "team" ? "ทีม" : "คน"} · {formatNumber(e.challengeCount)} โจทย์
                  </span>
                </div>
                <h2 className="font-display text-2xl font-bold">{e.name}</h2>
                <p className="text-label text-ink-2">
                  แข่ง {formatDateTime(e.startedAt)} ถึง {formatDateTime(e.endedAt)}
                </p>
                <div className="flex items-center gap-3 border-y border-line py-3">
                  {e.leader ? (
                    <>
                      <span className="sr-only">ผู้นำ อันดับ 1</span>
                      <span aria-hidden="true" className="inline-grid size-9 shrink-0 place-items-center rounded-lg bg-accent-fill font-display text-xl font-bold text-on-accent">1</span>
                      <span className="min-w-0 flex-1 font-semibold break-words">{e.leader.name}</span>
                      <span className="font-display text-xl font-bold tabular-nums">{formatNumber(e.leader.score)}<span className="sr-only"> คะแนน</span></span>
                    </>
                  ) : (
                    <span className="text-label text-ink-2">ยังไม่มีใครทำคะแนน</span>
                  )}
                </div>
                <ButtonLink href={`/scoreboard/${e.id}`} variant="secondary" size="sm" className="self-start">
                  <ListNumbers size={18} aria-hidden />
                  ดูตารางคะแนน
                </ButtonLink>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
