import { CaretRight, Flag, Trophy } from "@phosphor-icons/react/dist/ssr";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { serverApi } from "@/lib/api-server";
import { cn } from "@/lib/cn";
import { formatDateTime, formatNumber } from "@/lib/format";
import { Countdown } from "./countdown";
import { eventStatus, typeLabel } from "./lib";

/** Player dashboard: my events that are not over, with my score and rank (same ranking as the scoreboard). */
export async function MyEvents({ userId }: { userId: string }) {
  const { api } = await serverApi();
  const events = ((await api.events.get()).data ?? []).filter((e) => e.joined && !e.phase.ended);
  const rows = await Promise.all(
    events.map(async (e) => {
      const sb = e.phase.started ? (await api.events({ id: e.id }).scoreboard.get()).data : null;
      const me = sb?.individuals.find((r) => r.id === userId);
      const team = me?.teamId ? sb?.teams.find((t) => t.id === me.teamId) : undefined;
      return { e, standing: team ?? me, of: team ? sb!.teams.length : (sb?.individuals.length ?? 0) };
    }),
  );

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold">การแข่งขันของฉัน</h2>
        <ButtonLink href="/events" size="sm" variant="ghost">
          ดูทั้งหมด<CaretRight size={16} aria-hidden />
        </ButtonLink>
      </div>
      {rows.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Flag}
            title="ยังไม่มีการแข่งขันที่เข้าร่วม"
            description="เข้าร่วมด้วยรหัสจากผู้จัดงาน"
            action={<ButtonLink href="/events">เลือกการแข่งขัน</ButtonLink>}
          />
        </Panel>
      ) : (
        <ul className="flex flex-col gap-4">
          {rows.map(({ e, standing, of }) => {
            const s = eventStatus(e.phase);
            const when = `${formatDateTime(e.startedAt)} ถึง ${formatDateTime(e.endedAt)}`;
            if (e.phase.running)
              return (
                <li key={e.id} className="flex flex-col gap-4 rounded-panel border border-line bg-surface p-5 sm:p-6">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={s.tone}>{s.label}</Badge>
                    <span className="text-label text-ink-2 tabular-nums">{when}</span>
                  </div>
                  <h3 className="font-display text-2xl font-bold">{e.name}</h3>
                  <dl className="grid grid-cols-2 gap-4 border-y border-line py-4 sm:grid-cols-3">
                    <Stat label="เหลือเวลา" className="col-span-2 sm:col-span-1">
                      <span role="timer"><Countdown startedAt={e.startedAt} endedAt={e.endedAt} /></span>
                    </Stat>
                    <Stat label={e.type === "team" ? "อันดับทีม" : "อันดับ"}>
                      {standing ? <>{standing.rank}<span className="text-base font-normal text-ink-2">/{of}</span></> : "-"}
                    </Stat>
                    <Stat label="คะแนน">{standing ? formatNumber(standing.score) : "-"}</Stat>
                  </dl>
                  <div className="flex flex-wrap gap-2">
                    <ButtonLink href={`/events/${e.id}/board`}>
                      <Flag size={18} aria-hidden />เข้าสู่การแข่งขัน
                    </ButtonLink>
                    <ButtonLink href={`/events/${e.id}/scoreboard`} variant="secondary">
                      <Trophy size={18} aria-hidden />ตารางคะแนน
                    </ButtonLink>
                  </div>
                </li>
              );
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-4 rounded-panel border border-line bg-surface px-5 py-5 sm:px-6">
                <div className="min-w-0 flex-[1_1_16rem]">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone={s.tone}>{s.label}</Badge>
                    <span className="text-label text-ink-2 tabular-nums">{when}</span>
                  </div>
                  <h3 className="mt-2 text-lg font-semibold">{e.name}</h3>
                  <p className="text-label text-ink-2">
                    {typeLabel[e.type]}
                    {standing && (
                      <>
                        {" · "}
                        <span className="tabular-nums">อันดับ {standing.rank} จาก {of} · {formatNumber(standing.score)} คะแนน</span>
                      </>
                    )}
                  </p>
                </div>
                <ButtonLink href={e.phase.started ? `/events/${e.id}/board` : `/events/${e.id}`} size="sm" variant="secondary">
                  {e.phase.started ? "เปิดโจทย์" : "ดูรายละเอียด"}
                </ButtonLink>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function Stat({ label, className, children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("min-w-0", className)}>
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="font-display text-2xl font-bold whitespace-nowrap tabular-nums">{children}</dd>
    </div>
  );
}
