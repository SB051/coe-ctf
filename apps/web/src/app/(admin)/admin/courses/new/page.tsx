import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ButtonLink, EmptyState, Panel } from "@/components/ui";
import { CourseForm } from "@/features/admin-courses/course-form";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "สร้างคอร์ส" };

export default async function NewCoursePage() {
  const { api } = await serverApi();
  const { data, error } = await api.admin.courses.options.get();
  if (error) throw new Error("โหลดข้อมูลฟอร์มไม่สำเร็จ");
  const hasType = data.types.some((t) => t.status === "active");
  return (
    <>
      <AdminPageHeader
        back={{ href: "/admin/courses", label: "คอร์สเรียน" }}
        title="สร้างคอร์ส" description="สร้างคอร์สก่อน แล้วเพิ่มบทเรียนและคำถามในหน้าถัดไป" />
      <Panel className="max-w-3xl">
        {hasType ? (
          <CourseForm types={data.types} owners={data.owners} />
        ) : (
          <EmptyState
            title="ต้องมีประเภทคอร์สก่อน"
            description="เพิ่มประเภทคอร์สอย่างน้อย 1 ประเภท แล้วกลับมาสร้างคอร์ส"
            action={<ButtonLink href="/admin/courses/types" size="sm">ไปที่ประเภทคอร์ส</ButtonLink>}
          />
        )}
      </Panel>
    </>
  );
}
