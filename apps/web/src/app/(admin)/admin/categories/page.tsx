import { FolderSimple } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { CategoryLabel, EmptyState, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { CategoryDialog } from "@/features/admin-content/category-dialog";
import { FilterBar, ListFooter, ListStack, RowActions, StatusBadge } from "@/features/admin-content/list-parts";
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
  const { data, error } = await api.admin.categories.get({ query: { ...params, status } });
  if (error || !data) throw new Error("โหลดหมวดหมู่ไม่สำเร็จ");

  return (
    <>
      <AdminPageHeader title="หมวดหมู่" description="หมวดหมู่โจทย์ ใช้จัดกลุ่มบนกระดานโจทย์ ไอคอนเลือกจากชื่อหมวดหมู่" actions={<CategoryDialog />} />
      <ListStack>
        <FilterBar action="/admin/categories" search={{ name: "name", value: params.name, placeholder: "ค้นหาด้วยชื่อหมวดหมู่" }} status={status} />
        <Panel flush>
          {data.items.length === 0 ? (
            <EmptyState icon={FolderSimple} title="ไม่พบหมวดหมู่" description="ลองเปลี่ยนคำค้นหรือสถานะ หรือสร้างหมวดหมู่ใหม่" />
          ) : (
            <Table caption="รายการหมวดหมู่">
              <THead>
                <tr>
                  <Th>ชื่อหมวดหมู่</Th>
                  <Th numeric>โจทย์</Th>
                  <Th className="hidden sm:table-cell">สถานะ</Th>
                  <Th className="hidden md:table-cell">แก้ไขล่าสุด</Th>
                  <Th className="text-right"><span className="sr-only">จัดการ</span></Th>
                </tr>
              </THead>
              <TBody>
                {data.items.map((c) => (
                  <Tr key={c.id}>
                    <Td className="font-semibold">
                      <CategoryLabel name={c.name} />
                      {c.status !== "active" && <span className="ml-2 sm:hidden"><StatusBadge status={c.status} /></span>}
                    </Td>
                    <Td numeric>{formatNumber(c._count.challenges)}</Td>
                    <Td className="hidden sm:table-cell"><StatusBadge status={c.status} /></Td>
                    <Td className="hidden whitespace-nowrap text-ink-2 tabular-nums md:table-cell">{formatDateTime(c.updatedAt)}</Td>
                    <Td className="w-px">
                      <RowActions>
                        <CategoryDialog category={c} />
                        <StatusAction kind="categories" id={c.id} name={c.name} status={c.status} />
                      </RowActions>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Panel>
        <ListFooter total={data.total} page={data.page} pageSize={data.pageSize} hrefFor={(p) => pageHref("/admin/categories", params, p)} />
      </ListStack>
    </>
  );
}
