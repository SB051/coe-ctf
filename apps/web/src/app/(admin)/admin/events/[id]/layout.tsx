import { PresentationChart } from "@phosphor-icons/react/dist/ssr";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, ButtonLink } from "@/components/ui";
import { EventNav } from "@/features/admin-events/event-nav";
import { getEvent } from "@/features/admin-events/server";
import { eventPhase, typeLabel } from "@/features/admin-events/utils";
import { eventStatus } from "@/features/play/lib";
import { formatDateTime } from "@/lib/format";

export default async function EventLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const event = await getEvent((await params).id);
  // eslint-disable-next-line react-hooks/purity -- request-time clock, rendered once on the server
  const st = eventStatus(eventPhase(event, Date.now()));
  return (
    <>
      <AdminPageHeader
        back={{ href: "/admin/events", label: "การแข่งขัน" }}
        title={event.name}
        description={`แข่ง${typeLabel[event.type]} · รหัส ${event.code} · ${formatDateTime(event.startedAt)} ถึง ${formatDateTime(event.endedAt)}`}
        actions={
          <>
            {event.status === "deleted" ? <Badge>ปิดใช้งาน</Badge> : <Badge tone={st.tone}>{st.label}</Badge>}
            <span className="max-lg:hidden">
              <ButtonLink href={`/scoreboard/${event.id}`} variant="secondary" target="_blank" rel="noreferrer">
                <PresentationChart size={20} aria-hidden />
                โหมดโปรเจกเตอร์
              </ButtonLink>
            </span>
          </>
        }
      />
      <EventNav eventId={event.id} teamEvent={event.type === "team"} counts={event._count} />
      {children}
    </>
  );
}
