import type { Metadata } from "next";
import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { Meter, percent } from "@/features/learn/ui";
import { MyEvents } from "@/features/play/my-events";
import { serverApi } from "@/lib/api-server";
import { formatNumber } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "หน้าหลัก" };

export default async function HomePage() {
  const user = await requireUser();
  const { api } = await serverApi();
  const [stats, enrolled] = await Promise.all([api.courses.me.get(), api.courses.get({ query: { enrollment: "enrolled" } })]);
  const level = stats.data;
  const courses = enrolled.data ?? [];

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-xl font-semibold sm:text-2xl">สวัสดี {user.name || user.username}</h1>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <MyEvents userId={user.id} />

        <div className="flex flex-col gap-6">
          <Panel title="เลเวลคอร์สเรียน">
            {level ? (
              <>
                <p className="font-display text-4xl font-bold tabular-nums">Lv {level.level}</p>
                <Meter value={level.percentage} label="EXP ในเลเวลนี้" className="mt-3" />
                <p className="mt-2 text-sm text-ink-2 tabular-nums">
                  {level.isMax ? `เลเวลสูงสุดแล้ว · รวม ${formatNumber(level.exp)} EXP` : `${formatNumber(level.current)} / ${formatNumber(level.span)} EXP ถึงเลเวลถัดไป`}
                </p>
                <p className="mt-1 text-sm text-ink-2">
                  เรียนต่อเนื่อง <span className="font-semibold text-ink tabular-nums">{level.streak}</span> วัน
                </p>
              </>
            ) : (
              <p className="text-sm text-ink-2">โหลดเลเวลไม่สำเร็จ ลองรีเฟรชหน้า</p>
            )}
          </Panel>
          <Panel title="คอร์สที่เรียนอยู่" flush={courses.length > 0}>
            {courses.length === 0 ? (
              <EmptyState
                title="ยังไม่ได้ลงทะเบียนคอร์ส"
                description="เริ่มจากคอร์สพื้นฐาน 30 นาที แล้วค่อยลงแข่ง"
                action={<ButtonLink href="/courses" size="sm">เลือกคอร์ส</ButtonLink>}
              />
            ) : (
              <ul className="divide-y divide-line">
                {courses.map((c) => (
                  <li key={c.id}>
                    <Link href={`/courses/${c.id}`} className="block px-4 py-3 hover:bg-raised">
                      <span className="block font-medium">{c.name}</span>
                      <Meter value={percent(c.earnedExp, c.totalExp)} label={`ความคืบหน้า ${c.name}`} tone="accent" className="mt-2" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
