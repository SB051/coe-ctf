import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, ButtonLink, EmptyState, Pagination, Panel, Table, TBody, Td, Th, THead, Tr, categoryChannel } from "@/components/ui";
import { GalleryDemo } from "./gallery-demo";

// DEMO page for the admin shell and component gallery. Sample rows; admin slices replace this page.
const rows = [
  { name: "Robots ไม่ได้มีไว้กันคน", category: "Web", cat: 0, level: "ง่าย", solves: 41, status: "active" },
  { name: "สายไฟเส้นที่สาม", category: "Hardware", cat: 1, level: "ยาก", solves: 3, status: "active" },
  { name: "แพ็กเก็ตหลงทาง", category: "Network", cat: 2, level: "ปานกลาง", solves: 0, status: "deleted" },
];

export default async function AdminHome({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const page = Math.max(1, Number((await searchParams).page) || 1);
  return (
    <>
      <AdminPageHeader
        title="แดชบอร์ด"
        description="ภาพรวมระบบและตัวอย่างคอมโพเนนต์ที่ใช้ร่วมกันทุกหน้า"
        actions={<ButtonLink href="/admin/challenges/new">สร้างโจทย์</ButtonLink>}
      />
      <div className="flex flex-col gap-6">
        <Panel title="คลังโจทย์" description="3 โจทย์ จาก 3 หมวดหมู่" flush>
          <Table caption="รายการโจทย์">
            <THead>
              <tr>
                <Th>ชื่อโจทย์</Th>
                <Th>หมวดหมู่</Th>
                <Th>ความยาก</Th>
                <Th numeric>แก้ได้</Th>
                <Th>สถานะ</Th>
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => (
                <Tr key={r.name}>
                  <Td className="font-medium">{r.name}</Td>
                  <Td><Badge tone={categoryChannel(r.cat)}>{r.category}</Badge></Td>
                  <Td>{r.level}</Td>
                  <Td numeric>{r.solves}</Td>
                  <Td>{r.status === "active" ? <Badge tone="ok">ใช้งาน</Badge> : <Badge>ลบแล้ว</Badge>}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          <div className="flex justify-end border-t border-line px-4 py-3">
            <Pagination page={page} pageCount={7} hrefFor={(p) => `/admin?page=${p}`} />
          </div>
        </Panel>

        <Panel title="ตัวอย่างการโต้ตอบ">
          <GalleryDemo />
        </Panel>

        <Panel title="ทีมในงานนี้">
          <EmptyState
            title="ยังไม่มีทีมสมัคร"
            description="ทีมจะปรากฏที่นี่เมื่อผู้เล่นสร้างทีมในช่วงเปิดรับสมัคร"
            action={<ButtonLink href="/admin/teams" size="sm" variant="secondary">จัดการทีม</ButtonLink>}
          />
        </Panel>
      </div>
    </>
  );
}
