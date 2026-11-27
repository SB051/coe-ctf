import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, categoryChannel, EmptyState, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { CategoryDialog } from "@/features/admin-content/category-dialog";
import { FilterBar, ListFooter, StatusBadge } from "@/features/admin-content/list-parts";
import { one, pageHref } from "@/features/admin-content/list-query";
import { StatusAction } from "@/features/admin-content/status-action";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "หมวดหมู่" };

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function CategoriesPage({ searchParams }: { searchParams: Search }) {
  const sp = await searchParams;
  const params = { name: one(sp.name), status: one(sp.status), page: one(sp.page) };
  const status = params.status === "active" || params.status === "deleted" ? params.status : "";
  const { api } = await serverApi();
  const [{ data, error }, { data: options }] = await Promise.all([
    api.admin.categories.get({ query: { ...params, status } }),
    api.admin.categories.options.get(),
  ]);
  if (error || !data) throw new Error("โหลดหมวดหมู่ไม่สำเร็จ");
  const channel = new Map((options ?? []).map((c, i) => [c.id, categoryChannel(i)]));

  return (
    <>
      <AdminPageHeader title="หมวดหมู่" description="หมวดหมู่โจทย์ ใช้จัดกลุ่มและกำหนดสีบนกระดานโจทย์" actions={<CategoryDialog />} />
      <Panel flush>
        <FilterBar action="/admin/categories" search={{ name: "name", value: params.name, placeholder: "ค้นหาด้วยชื่อหมวดหมู่" }} status={status} />
        {data.items.length === 0 ? (
          <EmptyState title="ไม่พบหมวดหมู่" description="ลองเปลี่ยนคำค้นหรือสถานะ หรือสร้างหมวดหมู่ใหม่" />
        ) : (
          <Table caption="รายการหมวดหมู่">
            <THead>
              <tr>
                <Th>ชื่อหมวดหมู่</Th>
                <Th numeric>โจทย์</Th>
                <Th>สถานะ</Th>
                <Th>แก้ไขล่าสุด</Th>
                <Th className="text-right">จัดการ</Th>
              </tr>
            </THead>
            <TBody>
              {data.items.map((c) => (
                <Tr key={c.id}>
                  <Td><Badge tone={channel.get(c.id) ?? "neutral"}>{c.name}</Badge></Td>
                  <Td numeric>{formatNumber(c._count.challenges)}</Td>
                  <Td><StatusBadge status={c.status} /></Td>
                  <Td className="whitespace-nowrap text-ink-2">{formatDateTime(c.updatedAt)}</Td>
                  <Td className="text-right whitespace-nowrap">
                    <CategoryDialog category={c} />
                    <StatusAction kind="categories" id={c.id} name={c.name} status={c.status} />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <ListFooter total={data.total} page={data.page} pageSize={data.pageSize} hrefFor={(p) => pageHref("/admin/categories", params, p)} />
      </Panel>
    </>
  );
}

