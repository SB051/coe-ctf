import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ButtonLink, EmptyState, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { FilterBar, ListFooter, StatusBadge } from "@/features/admin-content/list-parts";
import { one, pageHref } from "@/features/admin-content/list-query";
import { StatusAction } from "@/features/admin-content/status-action";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "หน่วยงาน" };

export default async function OrganizationsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const params = { name: one(sp.name), status: one(sp.status), page: one(sp.page) };
  const status = params.status === "active" || params.status === "deleted" ? params.status : "";
  const { api } = await serverApi();
  const { data, error } = await api.admin.organizations.get({ query: { ...params, status } });
  if (error || !data) throw new Error("โหลดหน่วยงานไม่สำเร็จ");

  return (
    <>
      <AdminPageHeader title="หน่วยงาน" description="โรงเรียน มหาวิทยาลัย หรือองค์กรที่ผู้เล่นสังกัด" actions={<ButtonLink href="/admin/organizations/new">สร้างหน่วยงาน</ButtonLink>} />
      <Panel flush>
        <FilterBar action="/admin/organizations" search={{ name: "name", value: params.name, placeholder: "ค้นหาด้วยชื่อหน่วยงาน" }} status={status} />
        {data.items.length === 0 ? (
          <EmptyState title="ไม่พบหน่วยงาน" description="ลองเปลี่ยนคำค้นหรือสถานะ หรือสร้างหน่วยงานใหม่" />
        ) : (
          <Table caption="รายการหน่วยงาน">
            <THead>
              <tr>
                <Th>หน่วยงาน</Th>
                <Th>จังหวัด</Th>
                <Th>สถานะ</Th>
                <Th className="text-right">จัดการ</Th>
              </tr>
            </THead>
            <TBody>
              {data.items.map((o) => (
                <Tr key={o.id}>
                  <Td className="min-w-56">
                    <div className="flex items-center gap-3">
                      {o.logoUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- signed MinIO URL behind a redirect
                        <img src={o.logoUrl} alt="" loading="lazy" className="size-10 shrink-0 rounded-tag border border-line bg-raised object-contain" />
                      ) : (
                        <span className="grid size-10 shrink-0 place-items-center rounded-tag border border-line bg-raised font-display text-ink-2" aria-hidden>{o.name.slice(0, 1)}</span>
                      )}
                      <div className="min-w-0">
                        <Link href={`/admin/organizations/${o.id}`} className="font-medium underline-offset-4 hover:underline">{o.name}</Link>
                        {o.description && <p className="line-clamp-1 text-xs text-ink-2">{o.description}</p>}
                      </div>
                    </div>
                  </Td>
                  <Td className="whitespace-nowrap text-ink-2">{o.province || "-"}</Td>
                  <Td><StatusBadge status={o.status} /></Td>
                  <Td className="text-right whitespace-nowrap">
                    <ButtonLink href={`/admin/organizations/${o.id}`} size="sm" variant="ghost">แก้ไข</ButtonLink>
                    <StatusAction kind="organizations" id={o.id} name={o.name} status={o.status} />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <ListFooter total={data.total} page={data.page} pageSize={data.pageSize} hrefFor={(p) => pageHref("/admin/organizations", params, p)} />
      </Panel>
    </>
  );
}
