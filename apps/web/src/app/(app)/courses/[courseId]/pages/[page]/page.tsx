import { ArrowLeft, CaretDown, CheckCircle, Circle, DownloadSimple, LinkSimple, List, Lock, PencilSimple, PlayCircle } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Note } from "@/components/ui/note";
import { AnswerForm, HintButton, PageNav, SavePosition } from "@/features/learn/actions";
import { richContentClass } from "@/features/learn/rich-content";
import { Meter, percent } from "@/features/learn/ui";
import { serverApi } from "@/lib/api-server";
import { cn } from "@/lib/cn";

type Props = { params: Promise<{ courseId: string; page: string }> };

async function load({ courseId, page }: { courseId: string; page: string }) {
  const n = Number(page);
  if (!Number.isInteger(n) || n < 1) notFound();
  const { api } = await serverApi();
  const { data, error } = await api.courses({ id: courseId }).pages({ page: n }).get();
  if (error) {
    // Not enrolled -> detail page (with the enrol button); locked page -> back to the resume point.
    if ((error.status as number) === 403) redirect(`/courses/${courseId}${JSON.stringify(error.value).includes("QUESTION_REQUIRED") ? "/learn" : ""}`);
    notFound();
  }
  return data;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = await params;
  const { api } = await serverApi();
  const { data } = await api.courses({ id: p.courseId }).pages({ page: Number(p.page) || 1 }).get();
  return { title: data ? `${data.content.header} · ${data.course.name}` : "คอร์สเรียน" };
}

const kb = (bytes: number) => `${(bytes / 1024).toLocaleString("th-TH", { maximumFractionDigits: 1 })} KB`;

type Outline = Awaited<ReturnType<typeof load>>["outline"];

/** Course name, progress and the page list; shown as a side column on desktop and inside a disclosure on phones. */
function Contents({ courseId, courseName, outline, current, progress }: { courseId: string; courseName: string; outline: Outline; current: number; progress: { completed: number; count: number; earned: number; total: number } }) {
  return (
    <div className="flex flex-col gap-1">
      <Link href="/courses" className="inline-flex h-10 items-center gap-1.5 self-start text-label text-ink-2 hover:text-ink">
        <ArrowLeft size={16} aria-hidden /> คอร์สเรียน
      </Link>
      <Link href={`/courses/${courseId}`} className="text-lg font-semibold hover:underline">{courseName}</Link>
      <div className="mt-1.5 mb-3 flex items-center gap-2.5">
        <Meter value={percent(progress.earned, progress.total)} label="ความคืบหน้าของคอร์ส" tone="accent" className="flex-1" />
        <span className="text-sm text-ink-2 tabular-nums">{progress.completed}/{progress.count}</span>
      </div>
      <nav aria-label="สารบัญคอร์ส">
        <ol className="flex flex-col gap-0.5">
          {outline.map((o) => {
            const isCurrent = o.page === current;
            const label = (
              <>
                {o.completed ? (
                  <CheckCircle size={18} weight="fill" className="shrink-0 text-accent" aria-label="เรียนแล้ว" />
                ) : o.locked ? (
                  <Lock size={18} className="shrink-0 text-ink-2" aria-label="ล็อกอยู่" />
                ) : isCurrent ? (
                  <PlayCircle size={18} weight="fill" className="shrink-0" aria-hidden />
                ) : (
                  <Circle size={18} className="shrink-0 text-line-strong" aria-hidden />
                )}
                <span className="min-w-0 flex-1 leading-normal">
                  <span className="tabular-nums">{o.page}</span> {o.header}
                </span>
              </>
            );
            const cls = cn(
              "flex min-h-11 items-center gap-2.5 rounded-lg px-2.5 py-1.5",
              isCurrent ? "bg-selected font-semibold text-accent" : o.completed ? "text-ink" : "text-ink-2",
            );
            return (
              <li key={o.page}>
                {o.locked ? (
                  <span className={cls} title="ตอบคำถามก่อนหน้าให้ถูกก่อน">{label}</span>
                ) : (
                  <Link href={`/courses/${courseId}/pages/${o.page}`} aria-current={isCurrent ? "page" : undefined} className={cn(cls, !isCurrent && "transition-colors duration-120 ease-snap hover:bg-raised hover:text-ink")}>
                    {label}
                  </Link>
                )}
              </li>
            );
          })}
        </ol>
      </nav>
    </div>
  );
}

export default async function CoursePlayerPage({ params }: Props) {
  const p = await params;
  const d = await load(p);
  const { course, content, progress } = d;
  const q = content.question;
  const name = (n: number | null) => (n ? d.outline.find((o) => o.page === n)?.header : undefined);
  const contents = <Contents courseId={course.id} courseName={course.name} outline={d.outline} current={d.page} progress={progress} />;

  return (
    <div className="flex gap-12">
      <SavePosition courseId={course.id} page={d.page} />
      <aside className="hidden w-[300px] shrink-0 self-start border-r border-line pr-6 lg:sticky lg:top-24 lg:block">{contents}</aside>

      <div className="flex min-w-0 flex-1 flex-col gap-4">
        <details className="group rounded-control border border-line bg-surface lg:hidden">
          <summary className="flex min-h-13 cursor-pointer list-none items-center gap-2.5 px-3.5 py-2 [&::-webkit-details-marker]:hidden">
            <List size={20} aria-hidden className="shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs text-ink-2">สารบัญ · {course.name}</span>
              <span className="block truncate font-semibold">{content.header}</span>
            </span>
            <CaretDown size={18} aria-hidden className="shrink-0 transition-transform duration-120 ease-snap group-open:rotate-180" />
          </summary>
          <div className="border-t border-line px-3 pt-1 pb-3">{contents}</div>
        </details>

        <article className="flex max-w-[760px] min-w-0 flex-col gap-5 text-prose">
          <div className="flex flex-wrap items-center gap-2 text-label leading-normal text-ink-2">
            <span className="tabular-nums">หน้า {d.page} จาก {d.count}</span>
            <span aria-hidden>·</span>
            <span>{content.type === "question" ? "คำถาม" : "เนื้อหา"}</span>
            <Badge tone={content.completed ? "accent" : "neutral"}>
              {content.completed ? <CheckCircle size={14} weight="fill" aria-hidden /> : null}
              {content.exp} EXP{content.completed ? " ได้รับแล้ว" : ""}
            </Badge>
          </div>
          <div className="-mt-2">
            <h1 className="font-display text-3xl font-bold sm:text-4xl">{content.header}</h1>
            {content.headerDescription && <p className="mt-1 text-ink-2">{content.headerDescription}</p>}
          </div>
          {content.headerImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed MinIO URL
            <img src={content.headerImageUrl} alt="" className="aspect-[3/1] w-full rounded-control border border-line object-cover" />
          )}

          {content.html && (
            // Sanitized server-side by the API (allowlist, apps/api/src/features/learn/rules.ts).
            <div className={richContentClass} dangerouslySetInnerHTML={{ __html: content.html }} />
          )}

          {q && (
            <section aria-labelledby="exercise-title" className="flex flex-col gap-3 rounded-panel border border-line bg-surface p-5 text-base">
              <h2 id="exercise-title" className="flex items-center gap-2 text-lg font-semibold">
                <PencilSimple size={20} aria-hidden /> แบบฝึกหัด
              </h2>
              {q.description && <p className="whitespace-pre-wrap">{q.description}</p>}
              {q.challengeUrl && (
                <p className="flex items-center gap-2">
                  <LinkSimple size={18} aria-hidden className="shrink-0 text-ink-2" />
                  <a href={q.challengeUrl} target="_blank" rel="noopener noreferrer" className="break-all text-accent underline">{q.challengeUrl}</a>
                </p>
              )}
              {q.files.length > 0 && (
                <ul className="flex flex-col">
                  {q.files.map((f) => (
                    <li key={f.id}>
                      <a href={f.url} className="inline-flex min-h-10 items-center gap-2 text-accent hover:underline">
                        <DownloadSimple size={18} aria-hidden /> <span className="font-mono break-all">{f.name}</span>
                        <span className="text-sm text-ink-2 tabular-nums">({kb(f.size)})</span>
                      </a>
                    </li>
                  ))}
                </ul>
              )}
              {q.hasHint && !content.completed && <HintButton courseId={course.id} page={d.page} />}
              {content.completed ? (
                <Note tone="ok" role="status">ตอบถูกแล้ว</Note>
              ) : (
                <AnswerForm courseId={course.id} page={d.page} exp={content.exp} />
              )}
            </section>
          )}

          {!content.html && !q && <p className="text-ink-2">หน้านี้ยังไม่มีเนื้อหา</p>}

          <PageNav courseId={course.id} page={d.page} prev={d.prev} next={d.next} prevName={name(d.prev)} nextName={name(d.next)} type={content.type} completed={content.completed} exp={content.exp} />
        </article>
      </div>
    </div>
  );
}
