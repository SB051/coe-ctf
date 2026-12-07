import { Plus, Question, TextAlignLeft } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { ButtonLink } from "@/components/ui";
import { cn } from "@/lib/cn";

type Item = { id: string; type: "header" | "section" | "question"; header: string };

/** The course's contents beside the content editor; the one being edited is marked current. */
export function ContentOutline({ courseId, items, currentId }: { courseId: string; items: Item[]; currentId?: string }) {
  return (
    <section aria-labelledby="content-outline" className="rounded-panel border border-line bg-surface p-5 sm:p-6">
      <h2 id="content-outline" className="text-lg font-semibold">เนื้อหาทั้งหมด</h2>
      {items.length === 0 ? (
        <p className="mt-2 text-label text-ink-2">ยังไม่มีเนื้อหาอื่นในคอร์สนี้</p>
      ) : (
        <nav aria-label="เนื้อหาในคอร์ส" className="mt-2">
          <ol className="flex flex-col gap-0.5">
            {items.map((c, i) => {
              const current = c.id === currentId;
              const Icon = c.type === "question" ? Question : TextAlignLeft;
              return (
                <li key={c.id}>
                  <Link
                    href={`/admin/courses/${courseId}/contents/${c.id}/edit`}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-2 rounded-lg px-2 py-1.5 transition-colors duration-120 hover:bg-raised",
                      current && "bg-raised font-semibold",
                    )}
                  >
                    <span className="w-5 shrink-0 text-right text-sm text-ink-2 tabular-nums">{i + 1}</span>
                    <Icon aria-hidden size={18} className="shrink-0 text-ink-2" />
                    <span className="min-w-0 flex-1 break-words">
                      <span className="sr-only">{c.type === "question" ? "คำถาม: " : "บทเรียน: "}</span>
                      {c.header}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
        </nav>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <ButtonLink href={`/admin/courses/${courseId}/contents/new?type=section`} size="sm" variant="secondary"><Plus aria-hidden size={16} />เพิ่มบทเรียน</ButtonLink>
        <ButtonLink href={`/admin/courses/${courseId}/contents/new?type=question`} size="sm" variant="ghost"><Plus aria-hidden size={16} />เพิ่มคำถาม</ButtonLink>
      </div>
    </section>
  );
}
