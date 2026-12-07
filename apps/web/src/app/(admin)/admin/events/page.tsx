import { PencilSimple, Plus, SlidersHorizontal } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, ButtonLink, iconAction, EmptyState, Pagination, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { eventPhase, typeLabel } from "@/features/admin-events/utils";
import { FilterForm } from "@/features/admin-events/filter-form";
import { eventStatus } from "@/features/play/lib";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, formatNumber } from "@/lib/format";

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
  // eslint-disable-next-line react-hooks/purity -- request-time clock, rendered once on the server
  const now = Date.now();
  const filtered = Boolean(sp.name || type || status);

  return (
    <>
      <AdminPageHeader
        title="การแข่งขัน"
        description="สร้างการแข่งขัน ใส่โจทย์และคะแนน จัดการผู้เข้าร่วมและทีม"
        actions={
          <ButtonLink href="/admin/events/new">
            <Plus size={20} aria-hidden />
            สร้างการแข่งขัน
          </ButtonLink>
        }
      />
      <div className="flex flex-col gap-5">
        <FilterForm
          fields={[
            { name: "name", label: "ชื่อการแข่งขัน", defaultValue: sp.name },
            { name: "type", label: "ประเภท", defaultValue: type, options: [["solo", "เดี่ยว"], ["team", "ทีม"]] },
            { name: "status", label: "สถานะ", defaultValue: status, options: [["active", "ใช้งาน"], ["deleted", "ปิดใช้งาน"]] },
          ]}
        />
        <Panel flush>
          {total === 0 ? (
            filtered ? (
              <EmptyState title="ไม่พบการแข่งขัน" description="ลองเปลี่ยนคำค้นหรือตัวกรอง" />
            ) : (
              <EmptyState title="ยังไม่มีการแข่งขัน" description="สร้างการแข่งขันแรก แล้วเพิ่มโจทย์จากคลังโจทย์" action={<ButtonLink href="/admin/events/new" size="sm" variant="secondary">สร้างการแข่งขัน</ButtonLink>} />
            )
          ) : (
            <Table caption={`รายการการแข่งขัน ${total} รายการ`}>
              <THead>
                <tr>
                  <Th>การแข่งขัน</Th>
                  <Th className="max-md:hidden">ประเภท</Th>
                  <Th className="max-lg:hidden">ช่วงแข่งขัน</Th>
                  <Th numeric className="max-md:hidden">โจทย์</Th>
                  <Th numeric className="max-md:hidden">ผู้เข้าร่วม</Th>
                  <Th>สถานะ</Th>
                  <Th className="text-right">จัดการ</Th>
                </tr>
              </THead>
              <TBody>
                {(data?.items ?? []).map((e) => {
                  const st = eventStatus(eventPhase(e, now));
                  return (
                    <Tr key={e.id}>
                      <Td className="min-w-40">
                        <Link href={`/admin/events/${e.id}/challenges`} className="font-semibold underline-offset-2 hover:underline">{e.name}</Link>
                        <span className="block font-mono text-sm text-ink-2">{e.code}</span>
                      </Td>
                      <Td className="max-md:hidden">{typeLabel[e.type]}</Td>
                      <Td className="whitespace-nowrap text-ink-2 tabular-nums max-lg:hidden">
                        <span className="block text-ink">{formatDateTime(e.startedAt)}</span>
                        ถึง {formatDateTime(e.endedAt)}
                      </Td>
                      <Td numeric className="max-md:hidden">{formatNumber(e._count.eventChallenges)}</Td>
                      <Td numeric className="max-md:hidden">{formatNumber(e._count.roles)}</Td>
                      <Td>{e.status === "deleted" ? <Badge>ปิดใช้งาน</Badge> : <Badge tone={st.tone}>{st.label}</Badge>}</Td>
                      <Td>
                        <div className="flex justify-end gap-0.5">
                          <Link href={`/admin/events/${e.id}/challenges`} className={iconAction} aria-label={`จัดการ ${e.name}`} title="จัดการ">
                            <SlidersHorizontal size={20} aria-hidden />
                          </Link>
                          <Link href={`/admin/events/${e.id}`} className={iconAction} aria-label={`ตั้งค่า ${e.name}`} title="ตั้งค่า">
                            <PencilSimple size={20} aria-hidden />
                          </Link>
                        </div>
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          )}
          <div className="flex justify-end border-t border-line px-4 py-3 empty:hidden">
            <Pagination page={page} pageCount={Math.ceil(total / 20)} hrefFor={(p) => `/admin/events?${qs(p)}`} />
          </div>
        </Panel>
      </div>
    </>
  );
}
