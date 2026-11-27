import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, formatNumber } from "@/lib/format";
import { eventStatus, typeLabel } from "./lib";

/** Player dashboard panel: my events that are not over, with my score and rank (same ranking as the scoreboard). */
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
    <Panel title="การแข่งขันของฉัน" actions={<ButtonLink href="/events" size="sm" variant="secondary">ดูทั้งหมด</ButtonLink>} flush>
      {rows.length === 0 ? (
        <EmptyState title="ยังไม่มีการแข่งขันที่เข้าร่วม" description="เข้าร่วมด้วยรหัสจากผู้จัดงาน" action={<ButtonLink href="/events" size="sm">เลือกการแข่งขัน</ButtonLink>} />
      ) : (
        <ul className="divide-y divide-line">
          {rows.map(({ e, standing, of }) => {
            const s = eventStatus(e.phase);
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-4 px-4 py-3 sm:px-5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{e.name}</p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-2 text-sm text-ink-2">
                    <Badge tone={s.tone}>{s.label}</Badge>
                    {typeLabel[e.type]}, {e.phase.started ? `จบ ${formatDateTime(e.endedAt)}` : `เริ่ม ${formatDateTime(e.startedAt)}`}
                  </p>
                </div>
                {standing && (
                  <div className="text-right">
                    <p className="font-display text-lg font-semibold tabular-nums">
                      {formatNumber(standing.score)} <span className="text-sm font-normal text-ink-2">คะแนน</span>
                    </p>
                    <p className="text-xs text-ink-2 tabular-nums">{e.type === "team" ? "ทีม" : ""}อันดับ {standing.rank}/{of}</p>
                  </div>
                )}
                <ButtonLink href={e.phase.started ? `/events/${e.id}/board` : `/events/${e.id}`} size="sm">
                  {e.phase.started ? "เปิดโจทย์" : "ดูรายละเอียด"}
                </ButtonLink>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
