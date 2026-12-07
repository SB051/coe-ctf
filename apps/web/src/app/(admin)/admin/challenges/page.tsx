import { Paperclip, Plus, PuzzlePiece } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ButtonLink, CategoryLabel, EmptyState, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { EditLink, FilterBar, ListFooter, ListStack, RowActions, StatusBadge } from "@/features/admin-content/list-parts";
import { hardLevelLabel, one, pageHref } from "@/features/admin-content/list-query";
import { StatusAction } from "@/features/admin-content/status-action";
import { serverApi } from "@/lib/api-server";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "คลังโจทย์" };

const uuid = /^[0-9a-f-]{36}$/i;

export default async function ChallengesPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const params = { search: one(sp.search), category: one(sp.category), status: one(sp.status), page: one(sp.page) };
  const status = params.status === "active" || params.status === "deleted" ? params.status : "";
  const category = uuid.test(params.category) ? params.category : undefined;
  const { api } = await serverApi();
  const [{ data, error }, { data: used }] = await Promise.all([
    api.admin.challenges.get({ query: { ...params, status, category } }),
    api.admin.challenges.categories.get(),
  ]);
  if (error || !data) throw new Error("โหลดคลังโจทย์ไม่สำเร็จ");

  return (
    <>
      <AdminPageHeader
        title="คลังโจทย์"
        description="โจทย์ทั้งหมดที่นำไปใส่ในการแข่งขันหรือคอร์สได้"
        actions={<ButtonLink href="/admin/challenges/new"><Plus size={18} aria-hidden />สร้างโจทย์</ButtonLink>}
      />
      <ListStack>
        <FilterBar
          action="/admin/challenges"
          search={{ name: "search", value: params.search, placeholder: "ค้นหาด้วยชื่อโจทย์" }}
          extra={{
            name: "category", value: category ?? "", label: "หมวดหมู่",
            options: [{ value: "", label: "ทุกหมวดหมู่" }, ...(used ?? []).map((c) => ({ value: c.id, label: c.name }))],
          }}
          status={status}
        />
        <Panel flush>
          {data.items.length === 0 ? (
            <EmptyState icon={PuzzlePiece} title="ไม่พบโจทย์" description="ลองเปลี่ยนคำค้นหรือตัวกรอง หรือสร้างโจทย์ใหม่" action={<ButtonLink href="/admin/challenges/new" variant="secondary">สร้างโจทย์</ButtonLink>} />
          ) : (
            <Table caption="รายการโจทย์">
              <THead>
                <tr>
                  <Th>ชื่อโจทย์</Th>
                  <Th className="hidden sm:table-cell">หมวดหมู่</Th>
                  <Th className="hidden md:table-cell">ความยาก</Th>
                  <Th className="hidden lg:table-cell">คำตอบ</Th>
                  <Th>สถานะ</Th>
                  <Th className="hidden lg:table-cell">แก้ไขล่าสุด</Th>
                  <Th className="text-right"><span className="sr-only">จัดการ</span></Th>
                </tr>
              </THead>
              <TBody>
                {data.items.map((c) => (
                  <Tr key={c.id}>
                    <Td className="min-w-44">
                      <Link href={`/admin/challenges/${c.id}`} className="font-semibold underline-offset-4 hover:underline">{c.name}</Link>
                      {c._count.resources > 0 && (
                        <span className="ml-2 inline-flex items-center gap-1 text-sm whitespace-nowrap text-ink-2 tabular-nums"><Paperclip size={14} aria-hidden />{c._count.resources} ไฟล์</span>
                      )}
                    </Td>
                    <Td className="hidden whitespace-nowrap sm:table-cell">{c.category ? <CategoryLabel name={c.category.name} /> : <span className="text-ink-2">-</span>}</Td>
                    <Td className="hidden whitespace-nowrap md:table-cell">{c.hardLevel ? hardLevelLabel[c.hardLevel] : <span className="text-ink-2">-</span>}</Td>
                    <Td className="hidden whitespace-nowrap text-ink-2 lg:table-cell">{c.answerType === "flag" ? <span className="font-mono text-label">flag</span> : "ข้อความ"}</Td>
                    <Td><StatusBadge status={c.status} /></Td>
                    <Td className="hidden whitespace-nowrap text-ink-2 tabular-nums lg:table-cell">{formatDateTime(c.updatedAt)}</Td>
                    <Td className="w-px">
                      <RowActions>
                        <EditLink href={`/admin/challenges/${c.id}`} name={c.name} />
                        <StatusAction kind="challenges" id={c.id} name={c.name} status={c.status} />
                      </RowActions>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Panel>
        <ListFooter total={data.total} page={data.page} pageSize={data.pageSize} hrefFor={(p) => pageHref("/admin/challenges", params, p)} />
      </ListStack>
    </>
  );
}
