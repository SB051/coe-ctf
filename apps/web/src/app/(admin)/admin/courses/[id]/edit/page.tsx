import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Panel } from "@/components/ui";
import { CourseForm } from "@/features/admin-courses/course-form";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "แก้ไขคอร์ส" };

export default async function EditCoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const [course, options] = await Promise.all([api.admin.courses({ id }).get(), api.admin.courses.options.get()]);
  if (course.error) notFound();
  if (options.error) throw new Error("โหลดข้อมูลฟอร์มไม่สำเร็จ");
  return (
    <>
      <AdminPageHeader
        back={{ href: `/admin/courses/${id}`, label: course.data.name }}
        title="ตั้งค่าคอร์ส" description="ชื่อ รายละเอียด ประเภท เจ้าของ สถานะ และรูปปกของคอร์ส" />
      <Panel className="max-w-3xl">
        <CourseForm course={course.data} types={options.data.types} owners={options.data.owners} />
      </Panel>
    </>
  );
}
