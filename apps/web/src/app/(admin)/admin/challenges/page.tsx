import { Paperclip } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, ButtonLink, categoryChannel, EmptyState, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { FilterBar, ListFooter, StatusBadge } from "@/features/admin-content/list-parts";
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
  const [{ data, error }, { data: used }, { data: options }] = await Promise.all([
    api.admin.challenges.get({ query: { ...params, status, category } }),
    api.admin.challenges.categories.get(),
    api.admin.categories.options.get(),
  ]);
  if (error || !data) throw new Error("โหลดคลังโจทย์ไม่สำเร็จ");
  const channel = new Map((options ?? []).map((c, i) => [c.id, categoryChannel(i)]));

  return (
    <>
      <AdminPageHeader title="คลังโจทย์" description="โจทย์ทั้งหมดที่นำไปใส่ในการแข่งขันหรือคอร์สได้" actions={<ButtonLink href="/admin/challenges/new">สร้างโจทย์</ButtonLink>} />
      <Panel flush>
        <FilterBar
          action="/admin/challenges"
          search={{ name: "search", value: params.search, placeholder: "ค้นหาด้วยชื่อโจทย์" }}
          extra={{
            name: "category", value: category ?? "", label: "หมวดหมู่",
            options: [{ value: "", label: "ทุกหมวดหมู่" }, ...(used ?? []).map((c) => ({ value: c.id, label: c.name }))],
          }}
          status={status}
        />
        {data.items.length === 0 ? (
          <EmptyState title="ไม่พบโจทย์" description="ลองเปลี่ยนคำค้นหรือตัวกรอง หรือสร้างโจทย์ใหม่" action={<ButtonLink href="/admin/challenges/new" variant="secondary">สร้างโจทย์</ButtonLink>} />
        ) : (
          <Table caption="รายการโจทย์">
            <THead>
              <tr>
                <Th>ชื่อโจทย์</Th>
                <Th>หมวดหมู่</Th>
                <Th>ความยาก</Th>
                <Th>คำตอบ</Th>
                <Th>สถานะ</Th>
                <Th>แก้ไขล่าสุด</Th>
                <Th className="text-right">จัดการ</Th>
              </tr>
            </THead>
            <TBody>
              {data.items.map((c) => (
                <Tr key={c.id}>
                  <Td className="min-w-48">
                    <Link href={`/admin/challenges/${c.id}`} className="font-medium underline-offset-4 hover:underline">{c.name}</Link>
                    {c._count.resources > 0 && (
                      <span className="ml-2 inline-flex items-center gap-0.5 text-xs text-ink-2"><Paperclip size={14} aria-hidden />{c._count.resources} ไฟล์</span>
                    )}
                  </Td>
                  <Td>{c.category ? <Badge tone={channel.get(c.category.id) ?? "neutral"}>{c.category.name}</Badge> : <span className="text-ink-2">-</span>}</Td>
                  <Td className="whitespace-nowrap">{c.hardLevel ? hardLevelLabel[c.hardLevel] : "-"}</Td>
                  <Td className="whitespace-nowrap text-ink-2">{c.answerType === "flag" ? "flag" : "ข้อความ"}</Td>
                  <Td><StatusBadge status={c.status} /></Td>
                  <Td className="whitespace-nowrap text-ink-2">{formatDateTime(c.updatedAt)}</Td>
                  <Td className="text-right whitespace-nowrap">
                    <ButtonLink href={`/admin/challenges/${c.id}`} size="sm" variant="ghost">แก้ไข</ButtonLink>
                    <StatusAction kind="challenges" id={c.id} name={c.name} status={c.status} />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
        <ListFooter total={data.total} page={data.page} pageSize={data.pageSize} hrefFor={(p) => pageHref("/admin/challenges", params, p)} />
      </Panel>
    </>
  );
}
