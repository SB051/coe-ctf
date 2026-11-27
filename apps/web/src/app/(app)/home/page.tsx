import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { MyEvents } from "@/features/play/my-events";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "หน้าหลัก" };

// Event panel is live (play slice). The course panels are still demo data for the learn slice.
export default async function HomePage() {
  const user = await requireUser();
  const exp = { level: 2, current: 70, next: 100 };

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-xl font-semibold sm:text-2xl">สวัสดี {user.name || user.username}</h1>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <MyEvents userId={user.id} />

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
