import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, ButtonLink, EmptyState, Pagination, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { typeLabel } from "@/features/admin-events/utils";
import { FilterForm } from "@/features/admin-events/filter-form";
import { serverApi } from "@/lib/api-server";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "การแข่งขัน" };
type Search = { name?: string; type?: string; status?: string; page?: string };

export default async function EventsPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const type = sp.type === "solo" || sp.type === "team" ? sp.type : undefined;
  const status = sp.status === "active" || sp.status === "deleted" ? sp.status : undefined;
  const { api } = await serverApi();
  const { data } = await api.admin.events.get({ query: { page, name: sp.name || undefined, type, status } });
  const total = data?.total ?? 0;
  const qs = (p: number) => new URLSearchParams({ ...(sp.name && { name: sp.name }), ...(type && { type }), ...(status && { status }), page: String(p) }).toString();

  return (
    <>
      <AdminPageHeader title="การแข่งขัน" description="สร้างการแข่งขัน ใส่โจทย์และคะแนน จัดการผู้เข้าร่วมและทีม" actions={<ButtonLink href="/admin/events/new">สร้างการแข่งขัน</ButtonLink>} />
      <div className="flex flex-col gap-6">
        <Panel>
          <FilterForm
            className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_10rem_10rem_auto]"
            fields={[
              { name: "name", label: "ชื่อการแข่งขัน", defaultValue: sp.name },
              { name: "type", label: "ประเภท", defaultValue: type, options: [["solo", "เดี่ยว"], ["team", "ทีม"]] },
              { name: "status", label: "สถานะ", defaultValue: status, options: [["active", "ใช้งาน"], ["deleted", "ปิดใช้งาน"]] },
            ]}
          />
        </Panel>
        <Panel title="รายการการแข่งขัน" description={`${total} รายการ`} flush>
          {total === 0 ? (
            <EmptyState title="ยังไม่มีการแข่งขัน" description="สร้างการแข่งขันแรก แล้วเพิ่มโจทย์จากคลังโจทย์" action={<ButtonLink href="/admin/events/new" size="sm" variant="secondary">สร้างการแข่งขัน</ButtonLink>} />
          ) : (
            <Table caption="รายการการแข่งขัน">
              <THead>
                <tr>
                  <Th>การแข่งขัน</Th>
                  <Th>ประเภท</Th>
                  <Th>ช่วงแข่งขัน</Th>
                  <Th numeric>โจทย์</Th>
                  <Th numeric>ผู้เข้าร่วม</Th>
                  <Th>สถานะ</Th>
                </tr>
              </THead>
              <TBody>
                {(data?.items ?? []).map((e) => (
                  <Tr key={e.id}>
                    <Td className="min-w-48">
                      <Link href={`/admin/events/${e.id}/challenges`} className="font-medium underline-offset-2 hover:underline">{e.name}</Link>
                      <span className="block font-mono text-xs text-ink-2">{e.code}</span>
                    </Td>
                    <Td>{typeLabel[e.type]}</Td>
                    <Td className="text-sm whitespace-nowrap">
                      {formatDateTime(e.startedAt)}
                      <span className="block text-ink-2">ถึง {formatDateTime(e.endedAt)}</span>
                    </Td>
                    <Td numeric>{e._count.eventChallenges}</Td>
                    <Td numeric>{e._count.roles}</Td>
                    <Td>{e.status === "active" ? <Badge tone="accent">ใช้งาน</Badge> : <Badge>ปิดใช้งาน</Badge>}</Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
          <div className="flex justify-end px-4 py-3 empty:hidden">
            <Pagination page={page} pageCount={Math.ceil(total / 20)} hrefFor={(p) => `/admin/events?${qs(p)}`} />
          </div>
        </Panel>
      </div>
    </>
  );
}
