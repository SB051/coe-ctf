import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import { Trace, traceLevels } from "@/components/ui/trace";
import { typeLabel } from "@/features/play/lib";
import { serverApi } from "@/lib/api-server";
import { formatDateTime } from "@/lib/format";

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
  const nowX = (now - win.from) / (win.to - win.from);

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

      <section aria-labelledby="schedule" className="chrome bg-bezel text-chrome-ink">
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="schedule" className="font-display text-xl font-semibold">ตารางการแข่งขัน</h2>
            <p className="flex items-center gap-4 text-sm text-chrome-ink-2">
              <span className="flex items-center gap-2"><Legend level={0.5} />เปิดรับสมัคร</span>
              <span className="flex items-center gap-2"><Legend level={1} />แข่งขัน</span>
            </p>
          </div>
          <ol className="relative mt-6 flex flex-col">
            {events.length === 0 && <li className="border-t border-bezel-2 py-4 text-chrome-ink-2">ยังไม่มีการแข่งขันที่ประกาศ</li>}
            {events.map((e) => (
              <li key={e.id} className="grid grid-cols-1 gap-x-6 gap-y-1 border-t border-bezel-2 py-4 md:grid-cols-[16rem_1fr] md:items-center">
                <div>
                  <Link href={`/scoreboard/${e.id}`} className="font-medium hover:underline">{e.name}</Link>
                  <p className="text-sm text-chrome-ink-2">
                    {e.type}, เริ่ม {formatDateTime(e.start)}
                  </p>
                </div>
                <div className="relative h-10">
                  <Trace points={traceLevels(e, win)} animate className="absolute inset-0 h-full w-full text-signal" />
                  <span aria-hidden className="absolute inset-y-0 w-px bg-chrome-ink/40 md:-inset-y-4" style={{ left: `${nowX * 100}%` }} />
                </div>
              </li>
            ))}
          </ol>
          <p className="mt-2 border-t border-bezel-2 pt-3 text-sm text-chrome-ink-2 md:pl-[22rem]">เส้นแนวตั้งคือเวลาปัจจุบัน ช่วงที่แสดงคือ 7 วันก่อนถึง 21 วันข้างหน้า</p>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-8 px-4 py-12 sm:px-6 md:grid-cols-3 lg:px-8">
        {[
          ["แข่งแบบเดี่ยวหรือทีม", "ผู้จัดเลือกได้ต่องาน ทีมละหลายคน คะแนนรวมเป็นของทีม"],
          ["First blood ได้คะแนนพิเศษ", "คนแรกที่ส่ง flag ถูกได้โบนัส ถ้าส่งพร้อมกัน ระบบนับคนที่บันทึกก่อนเพียงคนเดียว"],
          ["เรียนเป็นคอร์ส เก็บ EXP", "อ่านเนื้อหา ตอบคำถาม สะสม EXP และเลเวล ต่อเนื่องได้ทุกวัน"],
        ].map(([t, d]) => (
          <div key={t} className="border-l-2 border-ink pl-4">
            <h3 className="font-display text-lg font-semibold">{t}</h3>
            <p className="mt-1 text-ink-2">{d}</p>
          </div>
        ))}
      </section>
    </>
  );
}

function Legend({ level }: { level: number }) {
  return (
    <svg viewBox="0 0 24 12" aria-hidden className="h-3 w-6 text-signal">
      <path d={`M0 11 H6 V${11 - level * 10} H18 V11 H24`} fill="none" stroke="currentColor" strokeWidth="2" />
    </svg>
  );
}
