import { CheckCircle, DownloadSimple, LinkSimple, Lock } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Panel } from "@/components/ui/panel";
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

export default async function CoursePlayerPage({ params }: Props) {
  const p = await params;
  const d = await load(p);
  const { course, content, progress } = d;
  const q = content.question;

  return (
    <div className="flex flex-col gap-5">
      <SavePosition courseId={course.id} page={d.page} />
      <nav aria-label="เส้นทาง" className="flex flex-wrap items-center gap-x-2 text-sm text-ink-2">
        <Link href="/courses" className="hover:underline">คอร์สเรียน</Link>/
        <Link href={`/courses/${course.id}`} className="hover:underline">{course.name}</Link>/
        <span className="text-ink tabular-nums">หน้า {d.page} จาก {d.count}</span>
      </nav>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_18rem]">
        <article className="min-w-0 overflow-hidden rounded-panel border border-line bg-surface">
          {content.headerImageUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- short-lived signed MinIO URL
            <img src={content.headerImageUrl} alt="" className="aspect-[3/1] w-full object-cover" />
          )}
          <header className="border-b border-line px-4 py-4 sm:px-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={content.type === "question" ? "outline" : "neutral"}>{content.type === "question" ? "คำถาม" : "เนื้อหา"}</Badge>
              <Badge tone={content.completed ? "accent" : "neutral"}>
                {content.completed ? <CheckCircle size={14} weight="fill" aria-hidden /> : null}
                {content.exp} EXP{content.completed ? " ได้รับแล้ว" : ""}
              </Badge>
            </div>
            <h1 className="mt-2 font-display text-xl font-semibold sm:text-2xl">{content.header}</h1>
            {content.headerDescription && <p className="mt-1 text-ink-2">{content.headerDescription}</p>}
          </header>

          <div className="flex flex-col gap-5 px-4 py-5 sm:px-6">
            {content.html && (
              // Sanitized server-side by the API (allowlist, apps/api/src/features/learn/rules.ts).
              <div className={richContentClass} dangerouslySetInnerHTML={{ __html: content.html }} />
            )}

            {q && (
              <div className="flex flex-col gap-4">
                {q.description && <p className="max-w-prose whitespace-pre-wrap">{q.description}</p>}
                {q.challengeUrl && (
                  <p className="flex items-center gap-2 text-sm">
                    <LinkSimple size={18} aria-hidden className="shrink-0 text-ink-2" />
                    <a href={q.challengeUrl} target="_blank" rel="noopener noreferrer" className="break-all text-accent underline">{q.challengeUrl}</a>
                  </p>
                )}
                {q.files.length > 0 && (
                  <ul className="flex flex-col gap-1 text-sm">
                    {q.files.map((f) => (
                      <li key={f.id}>
                        <a href={f.url} className="inline-flex min-h-10 items-center gap-2 text-accent hover:underline">
                          <DownloadSimple size={18} aria-hidden /> <span className="break-all">{f.name}</span>
                          <span className="text-ink-2 tabular-nums">({kb(f.size)})</span>
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                {q.hasHint && !content.completed && <HintButton courseId={course.id} page={d.page} />}
                {content.completed ? (
                  <p role="status" className="flex items-center gap-2 rounded-control border border-accent/60 bg-accent/10 px-3 py-2 text-accent">
                    <CheckCircle size={20} weight="fill" aria-hidden /> ตอบถูกแล้ว
                  </p>
                ) : (
                  <AnswerForm courseId={course.id} page={d.page} exp={content.exp} />
                )}
              </div>
            )}

            {!content.html && !q && <p className="text-ink-2">หน้านี้ยังไม่มีเนื้อหา</p>}
          </div>

          <footer className="border-t border-line px-4 py-4 sm:px-6">
            <PageNav courseId={course.id} page={d.page} prev={d.prev} next={d.next} type={content.type} completed={content.completed} exp={content.exp} />
          </footer>
        </article>

        <aside className="lg:sticky lg:top-24">
          <Panel title="สารบัญ" description={`${progress.completed}/${progress.count} หน้า · ${progress.earned}/${progress.total} EXP`} flush>
            <div className="px-4 pt-3 sm:px-5">
              <Meter value={percent(progress.earned, progress.total)} label="ความคืบหน้าของคอร์ส" tone={progress.completed === progress.count ? "accent" : "ink"} />
            </div>
            <ol className="flex flex-col py-2">
              {d.outline.map((o) => {
                const current = o.page === d.page;
                const label = (
                  <>
                    <span className="w-5 shrink-0 text-right text-xs text-ink-2 tabular-nums">{o.page}</span>
                    <span className={cn("min-w-0 flex-1 truncate", current && "font-semibold")}>{o.header}</span>
                    {o.completed ? (
                      <CheckCircle size={18} weight="fill" className="shrink-0 text-accent" aria-label="เรียนแล้ว" />
                    ) : o.locked ? (
                      <Lock size={16} className="shrink-0 text-ink-2" aria-label="ล็อกอยู่" />
                    ) : null}
                  </>
                );
                const cls = cn("flex min-h-10 items-center gap-2 border-l-2 px-4 text-sm sm:px-5", current ? "border-accent bg-raised" : "border-transparent");
                return (
                  <li key={o.page}>
                    {o.locked ? (
                      <span className={cn(cls, "text-ink-2")} title="ตอบคำถามก่อนหน้าให้ถูกก่อน">{label}</span>
                    ) : (
                      <Link href={`/courses/${course.id}/pages/${o.page}`} aria-current={current ? "page" : undefined} className={cn(cls, "hover:bg-raised")}>
                        {label}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ol>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
