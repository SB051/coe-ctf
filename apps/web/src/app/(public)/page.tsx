import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { typeLabel } from "@/features/play/lib";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, spanPercent } from "@/lib/format";

const DAY = 86_400_000;

export default async function LandingPage() {
  const { api } = await serverApi();
  // Server component rendered per request: the schedule window is relative to now.
  // eslint-disable-next-line react-hooks/purity
  const now = Date.now();
  const time = (d: Date | string) => new Date(d).getTime();
  const events = ((await api.public.events.get()).data ?? []).slice(0, 6).map((e) => ({
    id: e.id,
    name: e.name,
    type: typeLabel[e.type],
    registerStart: time(e.registerStartedAt),
    registerEnd: time(e.registerEndedAt),
    start: time(e.startedAt),
    end: time(e.endedAt),
  }));
  const win = { from: now - 7 * DAY, to: now + 21 * DAY };
  const nowX = ((now - win.from) / (win.to - win.from)) * 100;

  return (
    <>
      <section className="mx-auto max-w-6xl px-4 pt-12 pb-10 sm:px-6 sm:pt-16 lg:px-8">
        <h1 className="max-w-3xl font-display text-3xl font-bold text-balance sm:text-4xl">
          {/* Thai has no spaces: wrap phrases so lines break between them, not mid-phrase */}
          <span className="inline-block">ฝึกเจาะระบบ</span>
          <span className="inline-block">ในสนามที่ถูกกฎหมาย</span> <span className="inline-block">แล้วลงแข่งจริง</span>
        </h1>
        <p className="mt-4 max-w-prose text-lg text-ink-2">
          โจทย์ CTF จากภาควิชาวิศวกรรมคอมพิวเตอร์ ตั้งแต่เว็บ เครือข่าย ไปจนถึงฮาร์ดแวร์ พร้อมคอร์สปูพื้นฐานให้เริ่มได้แม้ไม่เคยแข่งมาก่อน
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <ButtonLink href="/register">สมัครสมาชิก</ButtonLink>
          <ButtonLink href="/courses" variant="secondary">
            ดูคอร์สเรียน
          </ButtonLink>
        </div>
      </section>

      <section aria-labelledby="schedule" className="mx-auto max-w-6xl px-4 pb-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 border-t border-ink pt-4">
          <h2 id="schedule" className="font-display text-xl font-semibold">ตารางการแข่งขัน</h2>
          <p className="flex items-center gap-4 text-sm text-ink-2">
            <span className="flex items-center gap-2"><span aria-hidden className="h-2 w-6 rounded-tag border border-accent" />เปิดรับสมัคร</span>
            <span className="flex items-center gap-2"><span aria-hidden className="h-2 w-6 rounded-tag bg-accent" />แข่งขัน</span>
          </p>
        </div>
        <ol className="mt-4 flex flex-col">
          {events.length === 0 && <li className="border-t border-line py-4 text-ink-2">ยังไม่มีการแข่งขันที่ประกาศ</li>}
          {events.map((e) => {
            const reg = spanPercent(e.registerStart, e.registerEnd, win);
            const run = spanPercent(e.start, e.end, win);
            return (
              <li key={e.id} className="grid grid-cols-1 gap-x-6 gap-y-2 border-t border-line py-4 md:grid-cols-[16rem_1fr] md:items-center">
                <div className="min-w-0">
                  <Link href={`/scoreboard/${e.id}`} className="font-medium text-accent hover:underline">{e.name}</Link>
                  <p className="text-sm text-ink-2">
                    {e.type}, เริ่ม {formatDateTime(e.start)}
                  </p>
                </div>
                {/* Gantt row: 7 days back to 21 days ahead; positions are real dates. */}
                <div aria-hidden className="relative h-6">
                  <span className="absolute inset-x-0 top-1/2 h-px bg-line" />
                  {reg && <span className="absolute top-1/2 h-2 -translate-y-1/2 rounded-tag border border-accent bg-paper" style={{ left: `${reg.left}%`, width: `${reg.width}%` }} />}
                  {run && <span className="absolute top-1/2 h-2 min-w-1 -translate-y-1/2 rounded-tag bg-accent" style={{ left: `${run.left}%`, width: `${run.width}%` }} />}
                  <span className="absolute -inset-y-1 w-px bg-ink" style={{ left: `${nowX}%` }} />
                </div>
              </li>
            );
          })}
        </ol>
        <p className="border-t border-line pt-3 text-sm text-ink-2 md:pl-[22rem]">เส้นแนวตั้งคือเวลาปัจจุบัน ช่วงที่แสดงคือ 7 วันก่อนถึง 21 วันข้างหน้า</p>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        {[
          ["แข่งแบบเดี่ยวหรือทีม", "ผู้จัดเลือกได้ต่องาน ทีมละหลายคน คะแนนรวมเป็นของทีม"],
          ["First blood ได้คะแนนพิเศษ", "คนแรกที่ส่ง flag ถูกได้โบนัส ถ้าส่งพร้อมกัน ระบบนับคนที่บันทึกก่อนเพียงคนเดียว"],
          ["เรียนเป็นคอร์ส เก็บ EXP", "อ่านเนื้อหา ตอบคำถาม สะสม EXP และเลเวล ต่อเนื่องได้ทุกวัน"],
        ].map(([t, d]) => (
          <div key={t} className="border-t border-line pt-4">
            <h3 className="font-display text-lg font-semibold">{t}</h3>
            <p className="mt-1 text-ink-2">{d}</p>
          </div>
        ))}
      </section>
    </>
  );
}
