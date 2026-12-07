import { ArrowRight, BookOpen, Broadcast, Drop, GraduationCap, ListNumbers, UsersThree } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { Countdown } from "@/features/play/countdown";
import { eventStatus, typeLabel } from "@/features/play/lib";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, formatNumber } from "@/lib/format";

const features = [
  { icon: UsersThree, title: "แข่งแบบเดี่ยวหรือทีม", text: "ผู้จัดเลือกได้ต่องาน ทีมละหลายคน คะแนนรวมเป็นของทีม" },
  { icon: Drop, title: "First blood ได้คะแนนพิเศษ", text: "คนแรกที่ส่ง flag ถูกได้โบนัส ถ้าส่งพร้อมกัน ระบบนับคนที่บันทึกก่อนเพียงคนเดียว" },
  { icon: BookOpen, title: "เรียนเป็นคอร์ส เก็บ EXP", text: "อ่านเนื้อหา ตอบคำถาม สะสม EXP และเลเวล ต่อเนื่องได้ทุกวัน" },
];

export default async function LandingPage() {
  const { api } = await serverApi();
  // Courses are optional on this page: any failure just hides the section.
  const [all, courses] = await Promise.all([
    api.public.events.get().then((r) => r.data ?? []),
    api.public.courses
      .get()
      .then((r) => r.data ?? [])
      .catch(() => []),
  ]);
  const events = all.slice(0, 6).map((e) => {
    const p = e.phase;
    // Row action: the scoreboard once play has started, otherwise the event page.
    const [cta, href, primary] = p.running
      ? ["ดูตารางคะแนน", `/scoreboard/${e.id}`, true]
      : p.ended
        ? ["ดูผล", `/scoreboard/${e.id}`, false]
        : ["ดูรายละเอียด", `/events/${e.id}`, p.registrationOpen];
    return { ...e, status: eventStatus(p), when: `${formatDateTime(e.startedAt)} – ${formatDateTime(e.endedAt)}`, cta, href, primary };
  });
  // Hero card: the running event, else the next one to start.
  const featured =
    all.find((e) => e.phase.running) ??
    all.filter((e) => !e.phase.ended).sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime())[0];

  return (
    <div>
      <section className="grid items-center gap-12 pt-8 pb-10 md:pt-18 md:pb-20 lg:grid-cols-2">
        <div className="flex flex-col items-start gap-5">
          <Badge>
            <GraduationCap size={14} aria-hidden />
            ภาควิชาวิศวกรรมคอมพิวเตอร์
          </Badge>
          <h1 className="font-display text-4xl font-bold text-balance md:text-5xl">
            {/* Thai has no spaces: wrap phrases so lines break between them, not mid-phrase */}
            <span className="inline-block">ฝึกเจาะระบบ</span>
            <span className="inline-block">ในสนามที่ถูกกฎหมาย</span> <span className="inline-block">แล้วลงแข่งจริง</span>
          </h1>
          <p className="max-w-[560px] text-lg leading-[1.75] text-ink-2">
            โจทย์ CTF จากภาควิชาวิศวกรรมคอมพิวเตอร์ ตั้งแต่เว็บ เครือข่าย ไปจนถึงฮาร์ดแวร์ พร้อมคอร์สปูพื้นฐานให้เริ่มได้แม้ไม่เคยแข่งมาก่อน
          </p>
          <div className="flex flex-wrap gap-3">
            <ButtonLink href="/register">
              <ArrowRight size={20} aria-hidden />
              สมัครสมาชิก
            </ButtonLink>
            <ButtonLink href="#schedule" variant="secondary">
              ดูตารางการแข่งขัน
            </ButtonLink>
          </div>
        </div>

        {featured && (
          <section aria-labelledby="featured-title" className="flex min-w-0 flex-col gap-5 rounded-panel bg-accent-fill p-6 text-on-accent sm:p-7">
            <span className="flex items-center gap-2 text-label font-semibold">
              <Broadcast size={18} aria-hidden />
              {featured.phase.running ? "กำลังแข่งขัน" : eventStatus(featured.phase).label}
            </span>
            <div>
              <h2 id="featured-title" className="font-display text-3xl font-bold">
                {featured.name}
              </h2>
              <p className="mt-1 text-on-accent-2">
                {typeLabel[featured.type]} · {formatDateTime(featured.startedAt)} – {formatDateTime(featured.endedAt)}
              </p>
            </div>
            <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 border-t border-on-accent-2 pt-5">
              <div className="min-w-0">
                <dt className="text-sm text-on-accent-2">{featured.phase.running ? "เหลือเวลา" : "เริ่มแข่ง"}</dt>
                <dd role={featured.phase.running ? "timer" : undefined} className="font-display text-3xl font-bold tabular-nums">
                  {featured.phase.running ? <Countdown startedAt={featured.startedAt} endedAt={featured.endedAt} /> : formatDateTime(featured.startedAt)}
                </dd>
              </div>
              <div>
                <dt className="text-sm text-on-accent-2">{featured.type === "team" ? "ทีม" : "ผู้เข้าแข่ง"}</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">{formatNumber(featured.teamCount)}</dd>
              </div>
              <div>
                <dt className="text-sm text-on-accent-2">โจทย์</dt>
                <dd className="font-display text-3xl font-bold tabular-nums">{formatNumber(featured.challengeCount)}</dd>
              </div>
            </dl>
            <Link
              href={featured.phase.running ? `/scoreboard/${featured.id}` : `/events/${featured.id}`}
              className="inline-flex h-11 items-center gap-2 self-start rounded-control bg-on-accent px-[18px] font-semibold text-deep transition-colors duration-120 ease-snap hover:bg-on-accent-2 focus-visible:outline-on-accent"
            >
              {featured.phase.running ? <ListNumbers size={20} aria-hidden /> : <ArrowRight size={20} aria-hidden />}
              {featured.phase.running ? "ดูตารางคะแนน" : "ดูรายละเอียด"}
            </Link>
          </section>
        )}
      </section>

      <section id="schedule" aria-labelledby="schedule-title" className="scroll-mt-4 pb-16">
        <div className="mb-5">
          <h2 id="schedule-title" className="font-display text-3xl font-bold">
            ตารางการแข่งขัน
          </h2>
          <p className="mt-1 text-ink-2">เวลาทั้งหมดเป็นเวลาประเทศไทย</p>
        </div>
        {events.length === 0 ? (
          <Panel>
            <p className="text-ink-2">ยังไม่มีการแข่งขันที่ประกาศ</p>
          </Panel>
        ) : (
          <>
            <Panel flush className="max-md:hidden">
              <Table caption="ตารางการแข่งขัน">
                <THead>
                  <tr>
                    <Th className="pl-6">การแข่งขัน</Th>
                    <Th>วันและเวลา</Th>
                    <Th>รูปแบบ</Th>
                    <Th>สถานะ</Th>
                    <Th className="pr-6 text-right">การดำเนินการ</Th>
                  </tr>
                </THead>
                <TBody>
                  {events.map((e) => (
                    <Tr key={e.id}>
                      <Td className="pl-6 font-semibold">{e.name}</Td>
                      <Td className="tabular-nums">{e.when}</Td>
                      <Td className="text-ink-2">{typeLabel[e.type]}</Td>
                      <Td>
                        <Badge tone={e.status.tone}>{e.status.label}</Badge>
                      </Td>
                      <Td className="pr-6 text-right">
                        <ButtonLink href={e.href} size="sm" variant={e.primary ? "primary" : "secondary"}>
                          {e.cta}
                        </ButtonLink>
                      </Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
            </Panel>
            <ul className="divide-y divide-line rounded-panel border border-line bg-surface md:hidden">
              {events.map((e) => (
                <li key={e.id} className="flex flex-col gap-1.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <strong className="min-w-0 text-md font-semibold">{e.name}</strong>
                    <Badge tone={e.status.tone}>{e.status.label}</Badge>
                  </div>
                  <span className="text-label tabular-nums">{e.when}</span>
                  <span className="text-label text-ink-2">{typeLabel[e.type]}</span>
                  <ButtonLink href={e.href} variant={e.primary ? "primary" : "secondary"} className="mt-1 self-start">
                    {e.cta}
                  </ButtonLink>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="features-title" className="pb-18">
        <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
          <h2 id="features-title" className="font-display text-3xl font-bold">
            {courses.length > 0 ? "เรียนระหว่างรอแข่ง" : "แข่งและเรียนในที่เดียว"}
          </h2>
          <Link href="/courses" className="inline-flex h-10 items-center rounded-control px-3.5 text-label font-semibold text-accent hover:bg-raised">
            ดูคอร์สทั้งหมด
          </Link>
        </div>
        {courses.length > 0 ? (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,300px),1fr))] gap-4">
            {courses.map((c) => (
              <Link
                key={c.id}
                href={`/courses/${c.id}`}
                className="min-w-0 rounded-panel border border-line bg-surface p-6 transition-colors duration-120 ease-snap hover:bg-raised"
              >
                <span aria-hidden className="grid size-11 place-items-center rounded-control bg-raised">
                  <BookOpen size={22} />
                </span>
                <h3 className="mt-4 mb-1 text-lg font-semibold">{c.name}</h3>
                {c.description && <p className="leading-[1.7] text-ink-2">{c.description}</p>}
                <p className="mt-3 text-label text-ink-2">
                  {formatNumber(c.pages)} บท{c.level && ` · ${c.level}`}
                </p>
              </Link>
            ))}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-3">
            {features.map(({ icon: Icon, title, text }) => (
              <article key={title} className="min-w-0 rounded-panel border border-line bg-surface p-6">
                <span aria-hidden className="grid size-11 place-items-center rounded-control bg-raised">
                  <Icon size={22} />
                </span>
                <h3 className="mt-4 mb-1 text-lg font-semibold">{title}</h3>
                <p className="leading-[1.7] text-ink-2">{text}</p>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
