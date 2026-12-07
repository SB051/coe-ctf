import { BookOpen, Fire } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { Meter, percent } from "@/features/learn/ui";
import { JoinForm } from "@/features/play/join-form";
import { MyEvents } from "@/features/play/my-events";
import { TeamCard } from "@/features/play/team-card";
import { serverApi } from "@/lib/api-server";
import { formatNumber } from "@/lib/format";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "หน้าหลัก" };

export default async function HomePage() {
  const user = await requireUser();
  const { api } = await serverApi();
  const [stats, enrolled, allEvents] = await Promise.all([api.courses.me.get(), api.courses.get({ query: { enrollment: "enrolled" } }), api.events.get()]);
  const events = (allEvents.data ?? []).filter((e) => e.joined && !e.phase.ended);
  const level = stats.data;
  const courses = enrolled.data ?? [];

  return (
    <div className="flex flex-col gap-7">
      <h1 className="font-display text-3xl font-bold sm:text-4xl">สวัสดี {user.name || user.username}</h1>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex min-w-0 flex-col gap-7">
          <MyEvents userId={user.id} events={events} />

          <section className="flex flex-col gap-4">
            <h2 className="text-xl font-semibold">เรียนต่อ</h2>
            {courses.length === 0 ? (
              <Panel>
                <EmptyState
                  icon={BookOpen}
                  title="ยังไม่ได้ลงทะเบียนคอร์ส"
                  description="เริ่มจากคอร์สพื้นฐาน 30 นาที แล้วค่อยลงแข่ง"
                  action={<ButtonLink href="/courses">เลือกคอร์ส</ButtonLink>}
                />
              </Panel>
            ) : (
              <ul className="flex flex-col gap-4">
                {courses.map((c) => (
                  <li key={c.id} className="flex flex-wrap items-center gap-4 rounded-panel border border-line bg-surface px-5 py-5 sm:px-6">
                    <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-raised">
                      <BookOpen size={24} />
                    </span>
                    <div className="min-w-0 flex-[1_1_15rem]">
                      <h3 className="text-lg font-semibold">{c.name}</h3>
                      <Meter value={percent(c.earnedExp, c.totalExp)} label={`ความคืบหน้า ${c.name}`} tone="accent" className="mt-2" />
                    </div>
                    <ButtonLink href={`/courses/${c.id}`} size="sm">เรียนต่อ</ButtonLink>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="เข้าร่วมการแข่งขัน" description="กรอกรหัสเข้าร่วมที่ได้จากผู้จัด">
            <JoinForm />
          </Panel>
          <TeamCard events={events} />
          <Panel title="เลเวลคอร์สเรียน">
            {level ? (
              <>
                <p className="font-display text-4xl font-bold tabular-nums">Lv {level.level}</p>
                <Meter value={level.percentage} label="EXP ในเลเวลนี้" tone="accent" className="mt-3" />
                <p className="mt-2 text-sm text-ink-2 tabular-nums">
                  {level.isMax ? `เลเวลสูงสุดแล้ว · รวม ${formatNumber(level.exp)} EXP` : `${formatNumber(level.current)} / ${formatNumber(level.span)} EXP ถึงเลเวลถัดไป`}
                </p>
                <p className="mt-4 flex items-center gap-1.5 border-t border-line pt-4 text-label text-ink-2">
                  <Fire size={18} weight={level.streak > 0 ? "fill" : "regular"} aria-hidden className={level.streak > 0 ? "text-accent" : undefined} />
                  เรียนต่อเนื่อง <span className="font-semibold text-ink tabular-nums">{level.streak}</span> วัน
                </p>
              </>
            ) : (
              <p className="text-label text-ink-2">โหลดเลเวลไม่สำเร็จ ลองรีเฟรชหน้า</p>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
