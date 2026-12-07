import type { Metadata } from "next";
import { Pagination, Panel } from "@/components/ui";
import { TeamsTable } from "@/features/admin-events/sections";
import { CreateTeamForm } from "@/features/admin-events/team-forms";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "ทีมในการแข่งขัน" };

export default async function EventTeamsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }) {
  const { id } = await params;
  const page = Math.max(1, Number((await searchParams).page) || 1);
  const { api } = await serverApi();
  const { data } = await api.admin.events({ id }).teams.get({ query: { page } });
  const total = data?.total ?? 0;
  return (
    <div className="flex flex-col gap-6">
      <Panel title="สร้างทีม" description="ทีมที่สร้างที่นี่อยู่ในการแข่งขันนี้ เพิ่มสมาชิกได้ในหน้าทีม">
        <CreateTeamForm eventId={id} />
      </Panel>
      <Panel title="ทีมทั้งหมด" description={`${total} ทีม รวมทีมที่ลบแล้ว`} flush>
        <TeamsTable rows={data?.items ?? []} />
        <div className="flex justify-end border-t border-line px-4 py-3 empty:hidden">
          <Pagination page={page} pageCount={Math.ceil(total / 20)} hrefFor={(p) => `/admin/events/${id}/teams?page=${p}`} />
        </div>
      </Panel>
    </div>
  );
}
