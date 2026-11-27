import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ButtonLink } from "@/components/ui";
import { EventNav } from "@/features/admin-events/event-nav";
import { getEvent } from "@/features/admin-events/server";
import { typeLabel } from "@/features/admin-events/utils";

export default async function EventLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const event = await getEvent((await params).id);
  return (
    <>
      <AdminPageHeader
        title={event.name}
        description={`การแข่งขันแบบ${typeLabel[event.type]} · รหัส ${event.code}${event.status === "deleted" ? " · ปิดใช้งาน" : ""}`}
        actions={<ButtonLink href="/admin/events" variant="secondary" size="sm">กลับไปรายการ</ButtonLink>}
      />
      <EventNav eventId={event.id} teamEvent={event.type === "team"} />
      {children}
    </>
  );
}
