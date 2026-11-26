import type { Metadata } from "next";
import { Badge, categoryChannel, channelFill } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { formatNumber } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "หน้าหลัก" };

// DEMO page for the player shell. Data below is sample data; the play/learn slices replace it.
const challenges = [
  { name: "Robots ไม่ได้มีไว้กันคน", category: "Web", cat: 0, score: 100, solved: true, solves: 41 },
  { name: "สายไฟเส้นที่สาม", category: "Hardware", cat: 1, score: 250, solved: false, solves: 3 },
  { name: "แพ็กเก็ตหลงทาง", category: "Network", cat: 2, score: 150, solved: false, solves: 0 },
];

export default async function HomePage() {
  const user = await requireUser();
  const exp = { level: 2, current: 70, next: 100 };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-xl font-semibold sm:text-2xl">สวัสดี {user.name || user.username}</h1>
        <p className="mt-1 text-ink-2">มีการแข่งขันที่เปิดอยู่ 1 รายการ</p>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Panel
          title="CoE CTF รอบฝึกซ้อม 2569"
          description="แข่งเดี่ยว ปิดรับคำตอบในอีก 9 วัน"
          actions={<ButtonLink href="/events" size="sm" variant="secondary">ดูโจทย์ทั้งหมด</ButtonLink>}
          flush
        >
          <ul className="divide-y divide-line">
            {challenges.map((c) => (
              <li key={c.name} className="flex items-center gap-4 px-4 py-3 sm:px-5">
                <span aria-hidden className={`h-10 w-1 shrink-0 rounded-full ${channelFill[categoryChannel(c.cat)]}`} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{c.name}</p>
                  <p className="text-sm text-ink-2">
                    <Badge tone={categoryChannel(c.cat)} className="mr-2">{c.category}</Badge>
                    {c.solves === 0 ? "ยังไม่มีใครแก้ได้" : `แก้ได้ ${formatNumber(c.solves)} คน`}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-display text-lg font-semibold tabular-nums">{c.score}</p>
                  {c.solved ? <Badge tone="ok">แก้แล้ว</Badge> : <span className="text-xs text-ink-2">คะแนน</span>}
                </div>
              </li>
            ))}
          </ul>
        </Panel>

        <div className="flex flex-col gap-6">
          <Panel title="เลเวลคอร์สเรียน">
            <p className="font-display text-4xl font-bold tabular-nums">Lv {exp.level}</p>
            <div className="mt-3 h-2 rounded-full bg-paper" role="progressbar" aria-valuemin={0} aria-valuemax={exp.next} aria-valuenow={exp.current} aria-label="EXP ในเลเวลนี้">
              <div className="h-full rounded-full bg-ink" style={{ width: `${(exp.current / exp.next) * 100}%` }} />
            </div>
            <p className="mt-2 text-sm text-ink-2 tabular-nums">
              {exp.current} / {exp.next} EXP ถึงเลเวลถัดไป
            </p>
          </Panel>
          <Panel title="คอร์สที่เรียนอยู่">
            <EmptyState
              title="ยังไม่ได้ลงทะเบียนคอร์ส"
              description="เริ่มจากคอร์สพื้นฐาน 30 นาที แล้วค่อยลงแข่ง"
              action={<ButtonLink href="/courses" size="sm">เลือกคอร์ส</ButtonLink>}
            />
          </Panel>
        </div>
      </div>
    </div>
  );
}
