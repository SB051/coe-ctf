import type { Metadata } from "next";
import { Panel } from "@/components/ui";
import { ChallengesPanel } from "@/features/admin-events/challenges-panel";
import { EventForm } from "@/features/admin-events/event-form";
import { RolesPanel } from "@/features/admin-events/roles-panel";
import { CompetitorsTable, LedgerTable, TeamsTable } from "@/features/admin-events/sections";
import { getEvent } from "@/features/admin-events/server";
import { serverApi } from "@/lib/api-server";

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
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <div>
        <h1 className="font-display text-xl font-semibold sm:text-2xl">{event.name}</h1>
        <p className="mt-1 text-ink-2">คุณเป็นผู้ร่วมจัดการแข่งขันนี้ ดูข้อมูลได้แต่แก้ไขไม่ได้</p>
      </div>
      <EventForm event={event} readOnly />
      <ChallengesPanel eventId={id} rows={challenges.data ?? []} readOnly />
      <RolesPanel eventId={id} rows={roles.data ?? []} readOnly />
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
