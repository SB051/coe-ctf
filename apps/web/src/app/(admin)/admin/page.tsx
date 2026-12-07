import { CaretRight, Plus } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, ButtonLink, EmptyState, Note, Panel, Stat, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { eventPhase, typeLabel } from "@/features/admin-events/utils";
import { eventStatus } from "@/features/play/lib";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, formatNumber } from "@/lib/format";

const today = new Intl.DateTimeFormat("th-TH", { dateStyle: "full", timeZone: "Asia/Bangkok" });

// Same badge as the events list (adds "เปิดรับสมัคร").
function statusBadge(e: Parameters<typeof eventPhase>[0] & { status: string }, now: number) {
  if (e.status !== "active") return <Badge>ปิดใช้งาน</Badge>;
  const st = eventStatus(eventPhase(e, now));
  return <Badge tone={st.tone}>{st.label}</Badge>;
}

export default async function AdminHome() {
  const { api } = await serverApi();
  // Read-only summaries from the existing list endpoints; a failed one shows "–" instead of breaking the page.
  // shortcut: live count only looks at the 100 newest events, add a stats endpoint if that stops being enough.
  const [accounts, events, courses] = await Promise.all([
    api.admin.accounts.get({ query: { page: 1, pageSize: 1 } }),
    api.admin.events.get({ query: { page: 1, pageSize: 100 } }),
    api.admin.courses.get({ query: { q: "", status: "active" } }),
  ]);
  const now = new Date();
  const eventItems = events.data?.items ?? [];
  const live = eventItems.filter((e) => e.status === "active" && new Date(e.startedAt) <= now && now < new Date(e.endedAt)).length;
  const n = (v: number | undefined) => (v === undefined ? "–" : formatNumber(v));

  const stats: Array<[string, string, string | null]> = [
    ["ผู้ใช้ทั้งหมด", n(accounts.data?.total), null],
    ["การแข่งขัน", n(events.data?.total), events.data ? `กำลังแข่ง ${formatNumber(live)} รายการ` : null],
    ["คอร์สที่เปิดใช้งาน", n(courses.data?.length), courses.data ? `${formatNumber(courses.data.reduce((s, c) => s + c.contentCount, 0))} เนื้อหา` : null],
  ];

  return (
    <>
      <AdminPageHeader
        title="แดชบอร์ด"
        description={today.format(now)}
        actions={<ButtonLink href="/admin/events/new"><Plus aria-hidden size={18} />สร้างการแข่งขัน</ButtonLink>}
      />
      <div className="flex flex-col gap-6">
        <dl className="grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(min(100%,12.5rem),1fr))]">
          {stats.map(([label, value, sub]) => (
            <Stat key={label} label={label} sub={sub}>
              {value}
            </Stat>
          ))}
        </dl>

        <Panel
          title="การแข่งขันล่าสุด"
          actions={
            <Link href="/admin/events" className="inline-flex h-10 items-center rounded-control px-3.5 text-label font-semibold text-accent transition-colors duration-120 hover:bg-raised">
              ดูทั้งหมด
            </Link>
          }
          flush
        >
          {events.error ? (
            <div className="p-5 sm:p-6">
              <Note tone="fault" role="alert">โหลดรายการการแข่งขันไม่สำเร็จ ลองรีเฟรชหน้า</Note>
            </div>
          ) : eventItems.length === 0 ? (
            <EmptyState
              title="ยังไม่มีการแข่งขัน"
              description="สร้างการแข่งขันแรก แล้วเพิ่มโจทย์จากคลังโจทย์"
              action={<ButtonLink href="/admin/events/new" size="sm" variant="secondary">สร้างการแข่งขัน</ButtonLink>}
            />
          ) : (
            <Table caption="การแข่งขันล่าสุด">
              <THead>
                <tr>
                  <Th>ชื่อ</Th>
                  <Th className="hidden md:table-cell">เริ่ม</Th>
                  <Th className="hidden md:table-cell">ประเภท</Th>
                  <Th numeric className="hidden sm:table-cell">ผู้เข้าร่วม</Th>
                  <Th>สถานะ</Th>
                  <Th className="w-14"><span className="sr-only">จัดการ</span></Th>
                </tr>
              </THead>
              <TBody>
                {eventItems.slice(0, 5).map((e) => (
                  <Tr key={e.id}>
                    <Td className="font-semibold break-words">{e.name}</Td>
                    <Td className="hidden whitespace-nowrap text-ink-2 md:table-cell">{formatDateTime(e.startedAt)}</Td>
                    <Td className="hidden md:table-cell">{typeLabel[e.type]}</Td>
                    <Td numeric className="hidden sm:table-cell whitespace-nowrap">
                      {e.type === "team" ? `${formatNumber(e._count.teams)} ทีม` : `${formatNumber(e._count.roles)} คน`}
                    </Td>
                    <Td>{statusBadge(e, now.getTime())}</Td>
                    <Td>
                      <Link
                        href={`/admin/events/${e.id}/challenges`}
                        aria-label={`จัดการ ${e.name}`}
                        title="จัดการ"
                        className="ml-auto grid size-10 place-items-center rounded-control text-ink transition-colors duration-120 hover:bg-raised"
                      >
                        <CaretRight aria-hidden size={20} />
                      </Link>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Panel>
      </div>
    </>
  );
}
