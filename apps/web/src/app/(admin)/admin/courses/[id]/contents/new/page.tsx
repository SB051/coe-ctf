import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Panel } from "@/components/ui";
import { ContentForm } from "@/features/admin-courses/content-form";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "เพิ่มเนื้อหา" };

export default async function NewContentPage({ params, searchParams }: {
  params: Promise<{ id: string }>; searchParams: Promise<{ type?: string }>;
}) {
  const { id } = await params;
  const type = (await searchParams).type === "question" ? "question" : "section";
  const { api } = await serverApi();
  const [course, options] = await Promise.all([api.admin.courses({ id }).get(), api.admin.courses.options.get()]);
  if (course.error) notFound();
  if (options.error) throw new Error("โหลดข้อมูลฟอร์มไม่สำเร็จ");
  return (
    <>
      <AdminPageHeader title={type === "question" ? "เพิ่มคำถาม" : "เพิ่มบทเรียน"} description={course.data.name} />
      <Panel>
        <ContentForm courseId={id} type={type} challenges={options.data.challenges} />
      </Panel>
    </>
  );
}
