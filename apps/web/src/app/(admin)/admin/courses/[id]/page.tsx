import { GearSix, Plus } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, ButtonLink, Panel } from "@/components/ui";
import { ContentList } from "@/features/admin-courses/content-list";
import { serverApi } from "@/lib/api-server";
import { formatDateTime, formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "รายละเอียดคอร์ส" };

export default async function AdminCourseDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const { data: course, error } = await api.admin.courses({ id }).get();
  if (error) notFound();
  const totalExp = course.contents.reduce((s, c) => s + c.exp, 0);
  const questions = course.contents.filter((c) => c.type === "question").length;

  const facts: Array<[string, React.ReactNode]> = [
    ["สถานะ", course.status === "active" ? <Badge tone="accent">เปิดใช้งาน</Badge> : <Badge>ปิดใช้งาน</Badge>],
    ["ประเภท", course.typeName],
    ["ระดับ", course.level],
    ["เจ้าของ", course.ownerName],
    ["EXP รวม", <span key="exp" className="tabular-nums">{formatNumber(totalExp)}</span>],
    ["แก้ไขล่าสุด", formatDateTime(course.updatedAt)],
  ];

  return (
    <>
      <AdminPageHeader
        back={{ href: "/admin/courses", label: "คอร์สเรียน" }}
       
        title={course.name}
        description={`${formatNumber(course.contents.length)} เนื้อหา · คำถาม ${formatNumber(questions)}`}
        actions={<ButtonLink href={`/admin/courses/${id}/edit`} variant="secondary"><GearSix aria-hidden size={18} />ตั้งค่าคอร์ส</ButtonLink>}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Panel
          title="เนื้อหาคอร์ส"
          description="ลากหรือกดลูกศรเพื่อจัดลำดับ ผู้เรียนเห็นตามลำดับนี้"
          actions={
            <>
              <ButtonLink href={`/admin/courses/${id}/contents/new?type=section`} size="sm"><Plus aria-hidden size={16} />เพิ่มบทเรียน</ButtonLink>
              <ButtonLink href={`/admin/courses/${id}/contents/new?type=question`} size="sm" variant="secondary"><Plus aria-hidden size={16} />เพิ่มคำถาม</ButtonLink>
            </>
          }
          flush
          className="order-2 lg:order-1"
        >
          <ContentList courseId={id} items={course.contents} />
        </Panel>

        <Panel title="ข้อมูลคอร์ส" className="order-1 lg:order-2">
          {course.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- signed-URL redirect, not optimisable
            <img src={course.coverUrl} alt="รูปปกคอร์ส" className="mb-3 aspect-video w-full rounded-control border border-line object-cover" />
          )}
          <dl>
            {facts.map(([k, v]) => (
              <div key={k} className="flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line py-2.5 first:border-t-0">
                <dt className="text-label text-ink-2">{k}</dt>
                <dd className="min-w-0 text-right break-words">{v}</dd>
              </div>
            ))}
          </dl>
          {course.description && <p className="mt-2 border-t border-line pt-4 text-label break-words whitespace-pre-line text-ink-2">{course.description}</p>}
        </Panel>
      </div>
    </>
  );
}
