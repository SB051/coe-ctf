import { CheckCircle, Circle, Lock, Question } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { EnrollButton } from "@/features/learn/actions";
import { Cover, Meter, percent } from "@/features/learn/ui";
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
      {done ? "ทบทวนคอร์ส" : completed === 0 ? "เริ่มเรียน" : `เรียนต่อหน้า ${c.resumePage}`}
    </ButtonLink>
  );

  return (
    <div className="flex flex-col gap-6">
      <nav aria-label="เส้นทาง" className="text-sm text-ink-2">
        <Link href="/courses" className="hover:underline">คอร์สเรียน</Link> / <span className="text-ink">{c.name}</span>
      </nav>

      <div>
        <div className="flex flex-wrap gap-2">
          <Badge>{c.type.name}</Badge>
          {c.level && <Badge>{c.level}</Badge>}
          {done && <Badge tone="accent">เรียนจบแล้ว</Badge>}
        </div>
        <h1 className="mt-2 font-display text-xl font-semibold sm:text-2xl">{c.name}</h1>
        {c.description && <p className="mt-2 max-w-prose whitespace-pre-line text-ink-2">{c.description}</p>}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="เนื้อหาในคอร์ส" description={`${count} หน้า · รวม ${total} EXP`} flush>
            {count === 0 ? (
              <p className="px-4 py-6 text-sm text-ink-2 sm:px-5">คอร์สนี้ยังไม่มีเนื้อหา</p>
            ) : (
              <ol className="divide-y divide-line">
                {c.outline.map((o) => {
                  const Icon = o.completed ? CheckCircle : o.locked ? Lock : o.type === "question" ? Question : Circle;
                  const row = (
                    <>
                      <span className="w-6 shrink-0 pt-0.5 text-right text-sm text-ink-2 tabular-nums">{o.page}</span>
                      <Icon size={20} weight={o.completed ? "fill" : "regular"} className={o.completed ? "mt-0.5 shrink-0 text-accent" : "mt-0.5 shrink-0 text-ink-2"} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block font-medium">{o.header}</span>
                        {o.headerDescription && <span className="block text-sm text-ink-2">{o.headerDescription}</span>}
                      </span>
                      <span className="shrink-0 text-right text-sm tabular-nums">
                        {o.type === "question" && <Badge tone="outline" className="mr-2">คำถาม</Badge>}
                        <span className="text-ink-2">{o.exp} EXP</span>
                      </span>
                      <span className="sr-only">{o.completed ? "เรียนแล้ว" : o.locked ? "ล็อกอยู่ ตอบคำถามก่อนหน้าก่อน" : "ยังไม่ได้เรียน"}</span>
                    </>
                  );
                  return (
                    <li key={o.page}>
                      {c.enrolled && !o.locked ? (
                        <Link href={`/courses/${c.id}/pages/${o.page}`} className="flex items-start gap-3 px-4 py-3 hover:bg-raised sm:px-5">{row}</Link>
                      ) : (
                        <div className="flex items-start gap-3 px-4 py-3 sm:px-5">{row}</div>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </Panel>
        </div>

        <aside className="order-first flex flex-col gap-4 lg:sticky lg:top-24 lg:order-none">
          <div className="overflow-hidden rounded-panel border border-line bg-surface">
            <div className={c.coverUrl ? undefined : "hidden lg:block"}>
              <Cover url={c.coverUrl} name={c.name} />
            </div>
            <div className="flex flex-col gap-4 p-4 sm:p-5">
              {c.enrolled ? (
                <div>
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-ink-2">ความคืบหน้า</span>
                    <span className="tabular-nums">{completed}/{count} หน้า</span>
                  </div>
                  <Meter value={percent(earned, total)} label="ความคืบหน้าของคอร์ส" tone={done ? "accent" : "ink"} className="mt-2" />
                  <p className="mt-1.5 text-sm text-ink-2 tabular-nums">{earned} / {total} EXP</p>
                </div>
              ) : (
                <p className="text-sm text-ink-2">ลงทะเบียนฟรี เรียนได้ทันทีและกลับมาเรียนต่อจากหน้าที่ค้างไว้ได้ทุกเมื่อ</p>
              )}
              {cta}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
