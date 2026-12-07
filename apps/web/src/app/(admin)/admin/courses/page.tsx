import { ListNumbers, MagnifyingGlass, PencilSimple, Plus } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, Button, ButtonLink, EmptyState, Input, Panel, Select, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "คอร์สเรียน" };

type Status = "active" | "deleted" | "all";

const iconLink = "grid size-10 place-items-center rounded-control text-ink transition-colors duration-120 hover:bg-raised";

export default async function AdminCoursesPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const sp = await searchParams;
  const status: Status = sp.status === "deleted" || sp.status === "all" ? sp.status : "active";
  const q = sp.q?.trim() ?? "";
  const { api } = await serverApi();
  const { data: courses, error } = await api.admin.courses.get({ query: { q, status } });
  if (error) throw new Error("โหลดรายการคอร์สไม่สำเร็จ");

  return (
    <>
      <AdminPageHeader
        title="คอร์สเรียน"
        description="สร้างคอร์ส จัดเนื้อหาบทเรียนและคำถาม และกำหนดตาราง EXP ของระดับผู้เรียน"
        actions={
          <>
            <ButtonLink href="/admin/courses/types" variant="secondary">ประเภทคอร์ส</ButtonLink>
            <ButtonLink href="/admin/courses/levels" variant="secondary">ระดับและ EXP</ButtonLink>
            <ButtonLink href="/admin/courses/new"><Plus aria-hidden size={18} />สร้างคอร์ส</ButtonLink>
          </>
        }
      />
      <div className="flex flex-col gap-5">
        <form className="flex flex-wrap items-center gap-3" role="search" aria-label="ค้นหาคอร์ส">
          <label className="min-w-0 flex-[1_1_16rem]">
            <span className="sr-only">ค้นหาคอร์ส</span>
            <Input name="q" type="search" defaultValue={q} placeholder="ค้นหาจากชื่อหรือรายละเอียด" icon={<MagnifyingGlass />} />
          </label>
          <label className="min-w-0 flex-[1_1_10rem] sm:max-w-50">
            <span className="sr-only">สถานะ</span>
            <Select name="status" defaultValue={status}>
              <option value="active">เปิดใช้งาน</option>
              <option value="deleted">ปิดใช้งาน</option>
              <option value="all">ทุกสถานะ</option>
            </Select>
          </label>
          <Button type="submit" variant="secondary">ค้นหา</Button>
        </form>

        <Panel flush>
          {courses.length === 0 ? (
            <EmptyState
              title={q ? "ไม่พบคอร์สที่ตรงกับคำค้น" : "ยังไม่มีคอร์ส"}
              description={q ? "ลองคำค้นอื่น หรือเปลี่ยนตัวกรองสถานะ" : "สร้างคอร์สแรก แล้วเพิ่มบทเรียนและคำถามให้ผู้เรียน"}
              action={!q && <ButtonLink href="/admin/courses/new" size="sm">สร้างคอร์ส</ButtonLink>}
            />
          ) : (
            <Table caption="รายการคอร์ส">
              <THead>
                <tr>
                  <Th>ชื่อคอร์ส</Th>
                  <Th numeric className="hidden sm:table-cell">เนื้อหา</Th>
                  <Th className="hidden md:table-cell">อัปเดต</Th>
                  <Th>สถานะ</Th>
                  <Th className="w-24"><span className="sr-only">จัดการ</span></Th>
                </tr>
              </THead>
              <TBody>
                {courses.map((c) => (
                  <Tr key={c.id}>
                    <Td>
                      <Link href={`/admin/courses/${c.id}`} className="group flex min-w-0 items-center gap-3 rounded-control">
                        {c.coverUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element -- signed-URL redirect, not optimisable
                          <img src={c.coverUrl} alt="" className="hidden aspect-video w-20 shrink-0 rounded-lg border border-line object-cover sm:block" />
                        ) : (
                          <span aria-hidden className="hidden aspect-video w-20 shrink-0 rounded-lg border border-line bg-raised sm:block" />
                        )}
                        <span className="min-w-0">
                          <span className="block font-semibold break-words group-hover:underline">{c.name}</span>
                          <span className="block text-sm text-ink-2">
                            {c.typeName} · {c.level}
                            <span className="sm:hidden"> · {formatNumber(c.contentCount)} เนื้อหา</span>
                          </span>
                        </span>
                      </Link>
                    </Td>
                    <Td numeric className="hidden sm:table-cell">{formatNumber(c.contentCount)}</Td>
                    <Td className="hidden whitespace-nowrap text-ink-2 md:table-cell">{formatDateTime(c.updatedAt)}</Td>
                    <Td>{c.status === "active" ? <Badge tone="accent">เปิดใช้งาน</Badge> : <Badge>ปิดใช้งาน</Badge>}</Td>
                    <Td>
                      <div className="flex justify-end gap-0.5">
                        <Link href={`/admin/courses/${c.id}`} aria-label={`จัดการเนื้อหา ${c.name}`} title="จัดการเนื้อหา" className={iconLink}>
                          <ListNumbers aria-hidden size={20} />
                        </Link>
                        <Link href={`/admin/courses/${c.id}/edit`} aria-label={`แก้ไขคอร์ส ${c.name}`} title="แก้ไขคอร์ส" className={iconLink}>
                          <PencilSimple aria-hidden size={20} />
                        </Link>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Panel>
        {courses.length > 0 && <p className="text-label text-ink-2">ทั้งหมด <span className="tabular-nums">{formatNumber(courses.length)}</span> คอร์ส</p>}
      </div>
    </>
  );
}
