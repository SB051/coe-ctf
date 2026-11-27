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

  return (
    <>
      <AdminPageHeader
        title={course.name}
        actions={<ButtonLink href={`/admin/courses/${id}/edit`} variant="secondary">แก้ไขคอร์ส</ButtonLink>}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]">
        <Panel
          title="เนื้อหาคอร์ส"
          description="ลากหรือกดลูกศรเพื่อจัดลำดับ ผู้เรียนเห็นตามลำดับนี้"
          actions={
            <div className="flex flex-wrap gap-2">
              <ButtonLink href={`/admin/courses/${id}/contents/new?type=section`} size="sm">เพิ่มบทเรียน</ButtonLink>
              <ButtonLink href={`/admin/courses/${id}/contents/new?type=question`} size="sm" variant="secondary">เพิ่มคำถาม</ButtonLink>
            </div>
          }
          flush
          className="order-2 lg:order-1"
        >
          <ContentList courseId={id} items={course.contents} />
        </Panel>

        <Panel title="ข้อมูลคอร์ส" className="order-1 lg:order-2">
          {course.coverUrl && (
            // eslint-disable-next-line @next/next/no-img-element -- signed-URL redirect, not optimisable
            <img src={course.coverUrl} alt="รูปปกคอร์ส" className="mb-4 aspect-video w-full rounded-control border border-line object-cover" />
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-ink-2">สถานะ</dt>
            <dd>{course.status === "active" ? <Badge tone="accent">เปิดใช้งาน</Badge> : <Badge>ปิดใช้งาน</Badge>}</dd>
            <dt className="text-ink-2">ประเภท</dt>
            <dd>{course.typeName}</dd>
            <dt className="text-ink-2">ระดับ</dt>
            <dd>{course.level}</dd>
            <dt className="text-ink-2">เจ้าของ</dt>
            <dd>{course.ownerName}</dd>
            <dt className="text-ink-2">เนื้อหา</dt>
            <dd className="tabular-nums">{course.contents.length} รายการ · คำถาม {questions}</dd>
            <dt className="text-ink-2">EXP รวม</dt>
            <dd className="tabular-nums">{formatNumber(totalExp)}</dd>
            <dt className="text-ink-2">แก้ไขล่าสุด</dt>
            <dd>{formatDateTime(course.updatedAt)}</dd>
          </dl>
          <p className="mt-4 text-sm break-words whitespace-pre-line text-ink-2">{course.description}</p>
        </Panel>
      </div>
    </>
  );
}
