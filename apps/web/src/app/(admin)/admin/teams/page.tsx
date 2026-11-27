import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Pagination, Panel } from "@/components/ui";
import { TeamsTable } from "@/features/admin-events/sections";
import { FilterForm } from "@/features/admin-events/filter-form";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "ทีม" };
type Search = { name?: string; event?: string; status?: string; page?: string };

export default async function TeamsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = sp.status === "active" || sp.status === "deleted" ? sp.status : undefined;
  const { api } = await serverApi();
  const [events, teams] = await Promise.all([
    api.admin.teams.events.get(),
    api.admin.teams.get({ query: { page, name: sp.name || undefined, eventId: sp.event || undefined, status } }),
  ]);
  const total = teams.data?.total ?? 0;
  const qs = (p: number) => new URLSearchParams({ ...(sp.name && { name: sp.name }), ...(sp.event && { event: sp.event }), ...(status && { status }), page: String(p) }).toString();

  return (
    <>
      <AdminPageHeader title="ทีม" description="ทีมของทุกการแข่งขันแบบทีม สร้างทีมใหม่ได้จากหน้าทีมของแต่ละการแข่งขัน" />
      <div className="flex flex-col gap-6">
        <Panel>
          <FilterForm
            className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_10rem_auto]"
            fields={[
              { name: "name", label: "ชื่อทีม", defaultValue: sp.name },
              { name: "event", label: "การแข่งขัน", defaultValue: sp.event, options: (events.data ?? []).map((e) => [e.id, e.name]) },
              { name: "status", label: "สถานะ", defaultValue: status, options: [["active", "ใช้งาน"], ["deleted", "ลบแล้ว"]] },
            ]}
          />
        </Panel>
        <Panel title="รายการทีม" description={`${total} ทีม`} flush>
          <TeamsTable rows={teams.data?.items ?? []} showEvent />
          <div className="flex justify-end px-4 py-3 empty:hidden">
            <Pagination page={page} pageCount={Math.ceil(total / 20)} hrefFor={(p) => `/admin/teams?${qs(p)}`} />
          </div>
        </Panel>
      </div>
    </>
  );
}
