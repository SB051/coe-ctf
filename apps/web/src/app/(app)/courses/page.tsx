import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { EnrollButton } from "@/features/learn/actions";
import { CatalogFilters } from "@/features/learn/catalog-filters";
import { Cover, LevelStrip, Meter, percent } from "@/features/learn/ui";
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
        <h1 className="font-display text-xl font-semibold sm:text-2xl">คอร์สเรียน</h1>
        <p className="mt-1 text-ink-2">เรียนทีละหน้า ตอบคำถามเพื่อเก็บ EXP และเลื่อนเลเวล</p>
      </div>

      {stats.data && <LevelStrip stats={stats.data} />}

      <CatalogFilters name={query.name} type={query.type} enrollment={enrollment} types={types.data ?? []} filtered={filtered} />

      <Panel flush title={`${list.length} คอร์ส`}>
        {list.length === 0 ? (
          <EmptyState
            title={filtered ? "ไม่พบคอร์สที่ตรงกับตัวกรอง" : "ยังไม่มีคอร์สเปิดสอน"}
            description={filtered ? "ลองคำค้นอื่น หรือล้างตัวกรองเพื่อดูคอร์สทั้งหมด" : "กลับมาดูอีกครั้งเมื่อผู้ดูแลเพิ่มคอร์สใหม่"}
            action={filtered ? <ButtonLink href="/courses" size="sm" variant="secondary">ล้างตัวกรอง</ButtonLink> : undefined}
          />
        ) : (
          <ul className="divide-y divide-line">
            {list.map((c) => {
              const done = c.enrolled && c.pages > 0 && c.earnedExp >= c.totalExp;
              return (
                <li key={c.id} className="grid grid-cols-[6rem_1fr] gap-4 px-4 py-4 sm:grid-cols-[10rem_1fr_auto] sm:items-center sm:px-5">
                  <Link href={`/courses/${c.id}`} tabIndex={-1} aria-hidden className="self-start overflow-hidden rounded-control border border-line">
                    <Cover url={c.coverUrl} name={c.name} />
                  </Link>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone="ch2">{c.type.name}</Badge>
                      {c.level && <Badge>{c.level}</Badge>}
                      {done && <Badge tone="ok">เรียนจบแล้ว</Badge>}
                    </div>
                    <h2 className="mt-1.5 font-display text-lg font-semibold">
                      <Link href={`/courses/${c.id}`} className="hover:underline">{c.name}</Link>
                    </h2>
                    <p className="mt-0.5 line-clamp-2 text-sm text-ink-2">{c.description}</p>
                    <p className="mt-1 text-xs text-ink-2 tabular-nums">
                      {c.pages} หน้า · {c.totalExp} EXP
                    </p>
                    {c.enrolled && (
                      <div className="mt-2 flex max-w-xs items-center gap-2">
                        <Meter value={percent(c.earnedExp, c.totalExp)} label={`ความคืบหน้า ${c.name}`} tone={done ? "ok" : "ink"} className="flex-1" />
                        <span className="text-xs text-ink-2 tabular-nums">{Math.round(percent(c.earnedExp, c.totalExp))}%</span>
                      </div>
                    )}
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    {c.enrolled ? (
                      <ButtonLink href={`/courses/${c.id}/learn`} variant={done ? "secondary" : "primary"} className="w-full sm:w-auto">
                        {done ? "ทบทวน" : "เรียนต่อ"}
                      </ButtonLink>
                    ) : (
                      <div className="flex gap-2">
                        <ButtonLink href={`/courses/${c.id}`} variant="secondary" className="flex-1 sm:flex-none">ดูรายละเอียด</ButtonLink>
                        <EnrollButton courseId={c.id} />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>
    </div>
  );
}
