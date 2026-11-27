import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Panel } from "@/components/ui";
import { ContentForm } from "@/features/admin-courses/content-form";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "แก้ไขเนื้อหา" };

export default async function EditContentPage({ params }: { params: Promise<{ id: string; contentId: string }> }) {
  const { id, contentId } = await params;
  const { api } = await serverApi();
  const [course, options] = await Promise.all([api.admin.courses({ id }).get(), api.admin.courses.options.get()]);
  if (course.error) notFound();
  if (options.error) throw new Error("โหลดข้อมูลฟอร์มไม่สำเร็จ");
  const content = course.data.contents.find((c) => c.id === contentId);
  if (!content) notFound();
  const type = content.type === "question" ? "question" : "section";
  return (
    <>
      <AdminPageHeader title={type === "question" ? "แก้ไขคำถาม" : "แก้ไขบทเรียน"} description={course.data.name} />
      <Panel>
        <ContentForm courseId={id} type={type} content={content} challenges={options.data.challenges} />
      </Panel>
    </>
  );
}
