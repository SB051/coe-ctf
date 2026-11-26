import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, Button, ButtonLink, EmptyState, Input, Panel, Select } from "@/components/ui";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "คอร์สเรียน" };

type Status = "active" | "deleted" | "all";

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
            <ButtonLink href="/admin/courses/new">สร้างคอร์ส</ButtonLink>
          </>
        }
      />
      <Panel flush>
        <form className="flex flex-wrap items-end gap-2 border-b border-line p-4 sm:px-5" role="search">
          <label className="min-w-0 flex-1 basis-56">
            <span className="sr-only">ค้นหาคอร์ส</span>
            <Input name="q" defaultValue={q} placeholder="ค้นหาจากชื่อหรือรายละเอียด" />
          </label>
          <label className="w-40">
            <span className="sr-only">สถานะ</span>
            <Select name="status" defaultValue={status}>
              <option value="active">เปิดใช้งาน</option>
              <option value="deleted">ปิดใช้งาน</option>
              <option value="all">ทุกสถานะ</option>
            </Select>
          </label>
          <Button type="submit" variant="secondary">ค้นหา</Button>
        </form>
        {courses.length === 0 ? (
          <EmptyState
            title={q ? "ไม่พบคอร์สที่ตรงกับคำค้น" : "ยังไม่มีคอร์ส"}
            description={q ? "ลองคำค้นอื่น หรือเปลี่ยนตัวกรองสถานะ" : "สร้างคอร์สแรก แล้วเพิ่มบทเรียนและคำถามให้ผู้เรียน"}
            action={!q && <ButtonLink href="/admin/courses/new" size="sm">สร้างคอร์ส</ButtonLink>}
          />
        ) : (
          <ul className="divide-y divide-line">
            {courses.map((c) => (
              <li key={c.id} className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:px-5">
                <Link href={`/admin/courses/${c.id}`} className="flex min-w-0 flex-1 items-center gap-4 rounded-control">
                  {c.coverUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element -- signed-URL redirect, not optimisable
                    <img src={c.coverUrl} alt="" className="aspect-video w-24 shrink-0 rounded-control border border-line object-cover" />
                  ) : (
                    <span aria-hidden className="aspect-video w-24 shrink-0 rounded-control border border-line bg-paper" />
                  )}
                  <span className="min-w-0">
                    <span className="block font-medium break-words">{c.name}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-2">
                      <Badge tone="ch4">{c.typeName}</Badge>
                      <span>{c.level}</span>
                      <span>· {c.contentCount} เนื้อหา</span>
                      {c.status === "deleted" && <Badge>ปิดใช้งาน</Badge>}
                    </span>
                  </span>
                </Link>
                <div className="flex shrink-0 gap-2">
                  <ButtonLink href={`/admin/courses/${c.id}`} size="sm" variant="secondary">จัดการเนื้อหา</ButtonLink>
                  <ButtonLink href={`/admin/courses/${c.id}/edit`} size="sm" variant="ghost">แก้ไขคอร์ส</ButtonLink>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </>
  );
}
