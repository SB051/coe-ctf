import { BookOpenText, CheckCircle, Play } from "@phosphor-icons/react/ssr";
import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { EnrollButton } from "@/features/learn/actions";
import { CatalogFilters } from "@/features/learn/catalog-filters";
import { Cover, CourseIcon, LevelStrip, Meter, percent } from "@/features/learn/ui";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "คอร์สเรียน" };

type Search = { name?: string; enrollment?: string; type?: string };
const enrollmentValues = ["all", "enrolled", "not_enrolled"] as const;
const uuid = /^[0-9a-f-]{36}$/i;

export default async function CoursesPage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = await searchParams;
  const enrollment = enrollmentValues.find((v) => v === sp.enrollment) ?? "all";
  const query = { name: sp.name?.slice(0, 100) || undefined, enrollment, type: sp.type && uuid.test(sp.type) ? sp.type : undefined };
  const { api } = await serverApi();
  const [courses, types, stats] = await Promise.all([api.courses.get({ query }), api.courses.types.get(), api.courses.me.get()]);
  const list = courses.data ?? [];
  const filtered = Boolean(query.name || query.type || enrollment !== "all");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="font-display text-3xl font-bold sm:text-4xl">คอร์สเรียน</h1>
        <p className="mt-0.5 text-ink-2">เรียนทีละหน้า ตอบคำถามเพื่อเก็บ EXP ความคืบหน้าบันทึกให้อัตโนมัติ</p>
      </div>

      {stats.data && <LevelStrip stats={stats.data} />}

      <CatalogFilters name={query.name} type={query.type} enrollment={enrollment} types={types.data ?? []} filtered={filtered} />

      {list.length === 0 ? (
        <Panel flush>
          <EmptyState
            icon={BookOpenText}
            title={filtered ? "ไม่พบคอร์สที่ตรงกับตัวกรอง" : "ยังไม่มีคอร์สเปิดสอน"}
            description={filtered ? "ลองคำค้นอื่น หรือล้างตัวกรองเพื่อดูคอร์สทั้งหมด" : "กลับมาดูอีกครั้งเมื่อผู้ดูแลเพิ่มคอร์สใหม่"}
            action={filtered ? <ButtonLink href="/courses" variant="secondary">ดูคอร์สทั้งหมด</ButtonLink> : undefined}
          />
        </Panel>
      ) : (
        <section aria-labelledby="course-count" className="flex flex-col gap-3">
          <h2 id="course-count" className="text-label text-ink-2 tabular-nums">{list.length} คอร์ส</h2>
          <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,290px),1fr))] gap-4">
            {list.map((c) => {
              const done = c.enrolled && c.pages > 0 && c.earnedExp >= c.totalExp;
              const pct = Math.round(percent(c.earnedExp, c.totalExp));
              return (
                <li key={c.id} className="flex min-w-0 flex-col gap-2.5 rounded-panel border border-line bg-surface p-5">
                  {c.coverUrl && (
                    <Link href={`/courses/${c.id}`} tabIndex={-1} aria-hidden className="mb-1 overflow-hidden rounded-control border border-line">
                      <Cover url={c.coverUrl} />
                    </Link>
                  )}
                  <div className="flex items-center justify-between gap-2">
                    <CourseIcon />
                    <div className="flex min-w-0 flex-wrap justify-end gap-1.5">
                      <Badge>{c.type.name}</Badge>
                      {c.level && <Badge>{c.level}</Badge>}
                    </div>
                  </div>
                  <h3 className="mt-1 text-lg font-semibold">
                    <Link href={`/courses/${c.id}`} className="hover:underline">{c.name}</Link>
                  </h3>
                  <p className="line-clamp-3 flex-1 text-ink-2">{c.description}</p>
                  <p className="text-sm text-ink-2 tabular-nums">{c.pages} หน้า · {c.totalExp} EXP</p>
                  {c.enrolled && (
                    <div className="flex items-center gap-2.5">
                      <Meter value={pct} label={`ความคืบหน้า ${c.name}`} tone="accent" className="flex-1" />
                      <span className="text-sm text-ink-2 tabular-nums">{pct}%</span>
                    </div>
                  )}
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    {!c.enrolled ? (
                      <>
                        <ButtonLink href={`/courses/${c.id}`} variant="secondary" size="sm">ดูรายละเอียด</ButtonLink>
                        <EnrollButton courseId={c.id} size="sm" />
                      </>
                    ) : done ? (
                      <>
                        <span className="inline-flex items-center gap-1.5 text-label font-semibold text-accent">
                          <CheckCircle size={18} weight="fill" aria-hidden /> เรียนจบแล้ว
                        </span>
                        <ButtonLink href={`/courses/${c.id}/learn`} variant="ghost" size="sm" className="ml-auto">ทบทวน</ButtonLink>
                      </>
                    ) : (
                      <ButtonLink href={`/courses/${c.id}/learn`} size="sm">
                        <Play size={16} weight="fill" aria-hidden /> เรียนต่อ
                      </ButtonLink>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
