import { UsersThree } from "@phosphor-icons/react/dist/ssr";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { initial } from "@/features/admin-events/utils";
import { serverApi } from "@/lib/api-server";
import type { EventListItem } from "./types";

/** Home side card (proto/Home): my team in the first upcoming/running team event I joined. Renders nothing without one. */
export async function TeamCard({ events }: { events: EventListItem[] }) {
  const ev = events.find((e) => e.type === "team");
  if (!ev) return null;
  const { api } = await serverApi();
  const e = (await api.events({ id: ev.id }).get()).data;
  if (!e) return null;
  const team = e.teams.find((t) => t.id === e.myTeamId);

  return (
    <Panel title={team ? `ทีม ${team.name}` : "ทีมของคุณ"} description={team ? `${e.name} · ${team.members.length}/${e.teamSizeLimit} คน` : e.name}>
      {team ? (
        <ul className="-mt-1 flex flex-col">
          {team.members.map((m) => (
            <li key={m.id} className="flex min-h-11 items-center gap-3 border-t border-line py-1.5 first:border-t-0">
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-control bg-raised text-sm font-semibold">{initial(m.name)}</span>
              <span className="min-w-0 truncate">{m.name}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-label text-ink-2">{e.phase.started ? "คุณยังไม่มีทีม และช่วงจัดทีมปิดแล้ว ติดต่อผู้จัดงาน" : "ยังไม่มีทีม สร้างหรือเข้าร่วมทีมก่อนเริ่มแข่ง"}</p>
      )}
      <ButtonLink href={`/events/${e.id}`} variant="secondary" size="sm" className="mt-4">
        <UsersThree size={18} aria-hidden />
        {team ? "ดูทีม" : "จัดทีม"}
      </ButtonLink>
    </Panel>
  );
}
