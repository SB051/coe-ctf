import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { TypeManager } from "@/features/admin-courses/type-manager";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "ประเภทคอร์ส" };

export default async function CourseTypesPage() {
  const { api } = await serverApi();
  const { data, error } = await api.admin.courses.types.get();
  if (error) throw new Error("โหลดประเภทคอร์สไม่สำเร็จ");
  return (
    <>
      <AdminPageHeader
        back={{ href: "/admin/courses", label: "คอร์สเรียน" }}
       
        title="ประเภทคอร์ส"
        description="ประเภทที่ปิดใช้งานจะเลือกไม่ได้ในคอร์สใหม่ คอร์สเดิมที่ใช้อยู่ไม่เปลี่ยน"
      />
      <TypeManager types={data} />
    </>
  );
}
