import { ArrowLeft, CheckCircle, Circle, Lock, Play, Question } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { EnrollButton } from "@/features/learn/actions";
import { Cover, CourseIcon, Meter, percent } from "@/features/learn/ui";
import { serverApi } from "@/lib/api-server";

type Props = { params: Promise<{ courseId: string }> };

async function load(courseId: string) {
  const { api } = await serverApi();
  const { data } = await api.courses({ id: courseId }).get();
  return data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const c = await load((await params).courseId);
  return { title: c?.name ?? "คอร์สเรียน" };
}

export default async function CourseDetailPage({ params }: Props) {
  const { courseId } = await params;
  const c = await load(courseId);
  if (!c) notFound();
  const { earned, total, completed, count } = c.progress;
  const done = c.enrolled && count > 0 && completed === count;

  const cta = !c.enrolled ? (
    <EnrollButton courseId={c.id} />
  ) : count === 0 ? null : (
    <ButtonLink href={`/courses/${c.id}/pages/${c.resumePage}`} variant={done ? "secondary" : "primary"}>
      {!done && <Play size={18} weight="fill" aria-hidden />}
      {done ? "ทบทวนคอร์ส" : completed === 0 ? "เริ่มเรียน" : `เรียนต่อหน้า ${c.resumePage}`}
    </ButtonLink>
  );

  return (
    <div className="flex flex-col gap-5">
      <Link href="/courses" className="inline-flex min-h-10 items-center gap-1.5 self-start text-label text-ink-2 hover:text-ink">
        <ArrowLeft size={16} aria-hidden /> คอร์สเรียน
      </Link>

      <div className="flex flex-wrap items-start gap-5">
        <CourseIcon size={72} />
        <div className="flex min-w-0 flex-[1_1_25rem] flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            {c.level && <Badge>{c.level}</Badge>}
            <Badge>{c.type.name}</Badge>
            {done && <Badge tone="accent">เรียนจบแล้ว</Badge>}
          </div>
          <h1 className="font-display text-3xl font-bold sm:text-4xl">{c.name}</h1>
          {c.description && <p className="max-w-[720px] text-md whitespace-pre-line text-ink-2">{c.description}</p>}
          <p className="text-label text-ink-2 tabular-nums">{count} หน้า · รวม {total} EXP</p>
        </div>
        {cta && <div className="flex flex-wrap gap-2">{cta}</div>}
      </div>

      <div className="flex flex-wrap items-start gap-6">
        <div className="flex min-w-0 flex-[999_1_35rem] flex-col gap-4">
          <h2 className="text-xl font-semibold">เนื้อหา</h2>
          <Panel flush>
            {count === 0 ? (
              <p className="px-5 py-6 text-ink-2">คอร์สนี้ยังไม่มีเนื้อหา</p>
            ) : (
              <ol className="divide-y divide-line">
                {c.outline.map((o) => {
                  const Icon = o.completed ? CheckCircle : o.locked ? Lock : o.type === "question" ? Question : Circle;
                  const row = (
                    <>
                      <span className="w-6 shrink-0 text-right text-ink-2 tabular-nums">{o.page}</span>
                      <Icon size={20} weight={o.completed ? "fill" : "regular"} className={o.completed ? "shrink-0 text-accent" : "shrink-0 text-ink-2"} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{o.header}</span>
                        {o.headerDescription && <span className="block text-sm text-ink-2">{o.headerDescription}</span>}
                      </span>
                      <span className="flex shrink-0 items-center gap-2 text-label">
                        {o.type === "question" && <span className="max-sm:hidden"><Badge>คำถาม</Badge></span>}
                        <span className="text-ink-2 tabular-nums">{o.exp} EXP</span>
                      </span>
                      <span className="sr-only">{o.completed ? "เรียนแล้ว" : o.locked ? "ล็อกอยู่ ตอบคำถามก่อนหน้าก่อน" : "ยังไม่ได้เรียน"}</span>
                    </>
                  );
                  const cls = "flex min-h-14 items-center gap-3 px-5 py-2.5";
                  return (
                    <li key={o.page}>
                      {c.enrolled && !o.locked ? (
                        <Link href={`/courses/${c.id}/pages/${o.page}`} className={`${cls} transition-colors duration-120 ease-snap hover:bg-raised`}>{row}</Link>
                      ) : (
                        <div className={cls}>{row}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>
        </div>

        <aside className="flex min-w-0 flex-[1_1_20rem] flex-col gap-4 lg:sticky lg:top-24">
          <section className="overflow-hidden rounded-panel border border-line bg-surface">
            {c.coverUrl && <Cover url={c.coverUrl} />}
            <div className="flex flex-col gap-3 p-5 sm:p-6">
              <h2 className="text-lg font-semibold">{c.enrolled ? "ความคืบหน้า" : "ก่อนเริ่ม"}</h2>
              {c.enrolled ? (
                <div>
                  <div className="flex items-center gap-2.5">
                    <Meter value={percent(earned, total)} label="ความคืบหน้าของคอร์ส" tone="accent" className="flex-1" />
                    <span className="text-sm text-ink-2 tabular-nums">{completed}/{count}</span>
                  </div>
                  <p className="mt-1.5 text-sm text-ink-2 tabular-nums">{earned} / {total} EXP</p>
                </div>
              ) : (
                <p>ลงทะเบียนฟรี เรียนได้ทันทีและกลับมาเรียนต่อจากหน้าที่ค้างไว้ได้ทุกเมื่อ</p>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
