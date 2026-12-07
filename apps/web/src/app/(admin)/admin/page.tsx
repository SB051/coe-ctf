import { CaretRight, Drop, Flag, Plus, UserPlus } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, ButtonLink, EmptyState, Note, Panel, Stat, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { eventPhase, typeLabel } from "@/features/admin-events/utils";
import { eventStatus } from "@/features/play/lib";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, formatNumber } from "@/lib/format";

const today = new Intl.DateTimeFormat("th-TH", { dateStyle: "full", timeZone: "Asia/Bangkok" });
const hourFmt = new Intl.DateTimeFormat("th-TH", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Bangkok" });

type Hour = { hour: string; total: number; correct: number };

/** Plain-div bar chart; the sr-only table is the text alternative. */
function HourlyChart({ hours }: { hours: Hour[] }) {
  const max = Math.max(1, ...hours.map((h) => h.total));
  return (
    <>
      <div aria-hidden className="flex h-52 items-end gap-1 border-b border-line pt-2">
        {hours.map((h, i) => (
          <div key={h.hour} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1.5" title={`${hourFmt.format(new Date(h.hour))} ส่ง ${h.total} ถูก ${h.correct}`}>
            <span className="text-xs text-ink-2 tabular-nums max-lg:hidden">{h.total > 0 ? formatNumber(h.total) : ""}</span>
            <span className="w-full max-w-9 rounded-t-md bg-accent-fill" style={{ height: `${(h.total / max) * 100}%` }} />
            <span className={i % 3 === 0 ? "text-xs whitespace-nowrap text-ink-2 tabular-nums" : "invisible text-xs"}>{hourFmt.format(new Date(h.hour))}</span>
          </div>
        ))}
      </div>
      <table className="sr-only">
        <caption>จำนวนการส่ง flag ต่อชั่วโมง 24 ชั่วโมงล่าสุด</caption>
        <thead>
          <tr><th scope="col">ชั่วโมง</th><th scope="col">ส่งทั้งหมด</th><th scope="col">ถูก</th></tr>
        </thead>
        <tbody>
          {hours.map((h) => (
            <tr key={h.hour}><th scope="row">{hourFmt.format(new Date(h.hour))}</th><td>{h.total}</td><td>{h.correct}</td></tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

const activityIcon = { first_blood: Drop, solve: Flag, register: UserPlus } as const;
function activityText(a: { kind: keyof typeof activityIcon; actorName: string; subject: string | null }) {
  const who = a.actorName || "ผู้ใช้ที่ยังไม่ตั้งชื่อ";
  if (a.kind === "register") return `${who} สมัครสมาชิก`;
  return a.kind === "first_blood" ? `${who} ได้ first blood โจทย์ ${a.subject}` : `${who} ทำโจทย์ ${a.subject} ได้`;
}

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
  const [dash, accounts, events, courses] = await Promise.all([
    api.admin.dashboard.get(),
    api.admin.accounts.get({ query: { page: 1, pageSize: 1 } }),
    api.admin.events.get({ query: { page: 1, pageSize: 100 } }),
    api.admin.courses.get({ query: { q: "", status: "active" } }),
  ]);
  const now = new Date();
  const eventItems = events.data?.items ?? [];
  const live = eventItems.filter((e) => e.status === "active" && new Date(e.startedAt) <= now && now < new Date(e.endedAt)).length;
  const n = (v: number | undefined) => (v === undefined ? "–" : formatNumber(v));

  const d = dash.data;
  const hours = d?.submissionsPerHour ?? [];
  const dayTotal = hours.reduce((s, h) => s + h.total, 0);
  const dayCorrect = hours.reduce((s, h) => s + h.correct, 0);

  const stats: Array<[string, string, string | null]> = [
    ["ผู้ใช้ทั้งหมด", n(accounts.data?.total), d ? `+${formatNumber(d.newUsersThisWeek)} ใน 7 วันที่ผ่านมา` : null],
    ["การแข่งขัน", n(events.data?.total), events.data ? `กำลังแข่ง ${formatNumber(live)} รายการ` : null],
    ["flag ที่ส่งวันนี้", n(d?.submissionsToday), d ? `ถูก ${formatNumber(d.correctToday)} ครั้ง` : null],
    ["ผู้เรียนใน 7 วันที่ผ่านมา", n(d?.activeLearnersThisWeek), d ? `${formatNumber(d.activeCoursesThisWeek)} คอร์ส` : null],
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

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22.5rem]">
          <div className="flex min-w-0 flex-col gap-6">
            <Panel
              title="การส่ง flag ต่อชั่วโมง"
              description={d ? `24 ชั่วโมงล่าสุด · ถูก ${formatNumber(dayCorrect)} จาก ${formatNumber(dayTotal)} ครั้ง` : undefined}
            >
              {d ? <HourlyChart hours={hours} /> : <Note tone="fault" role="alert">โหลดสถิติไม่สำเร็จ ลองรีเฟรชหน้า</Note>}
            </Panel>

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

          <Panel title="กิจกรรมล่าสุด">
            {!d ? (
              <Note tone="fault" role="alert">โหลดกิจกรรมไม่สำเร็จ ลองรีเฟรชหน้า</Note>
            ) : d.recentActivity.length === 0 ? (
              <p className="text-label text-ink-2">ยังไม่มีกิจกรรม</p>
            ) : (
              <ul className="-mb-3">
                {d.recentActivity.map((a, i) => {
                  const Icon = activityIcon[a.kind];
                  return (
                    <li key={i} className="flex gap-3 border-t border-line py-3 first:border-t-0 first:pt-0">
                      <Icon aria-hidden size={18} className="mt-0.5 shrink-0 text-ink-2" />
                      <span className="min-w-0 flex-1 text-label break-words">
                        {activityText(a)}
                        <span className="block text-ink-2 tabular-nums">{formatDateTime(a.at)}</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </>
  );
}
