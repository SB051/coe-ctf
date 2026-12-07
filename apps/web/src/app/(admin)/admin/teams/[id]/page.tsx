import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ButtonLink } from "@/components/ui";
import { TeamEditor } from "@/features/admin-events/team-forms";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "จัดการทีม" };

export default async function TeamPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const { data: team } = await api.admin.teams({ id }).get();
  if (!team) notFound();
  return (
    <>
      <AdminPageHeader
        back={{ href: "/admin/teams", label: "ทีม" }}
       
        title={team.name}
        description={`ทีมในการแข่งขัน ${team.event.name}`}
        actions={<ButtonLink href={`/admin/events/${team.eventId}/teams`} variant="secondary">ทีมทั้งหมดของงานนี้</ButtonLink>}
      />
      <TeamEditor team={team} />
    </>
  );
}
