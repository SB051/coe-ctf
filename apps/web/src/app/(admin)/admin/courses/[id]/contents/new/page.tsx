import { GearSix } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ButtonLink } from "@/components/ui";
import { ContentOutline } from "@/features/admin-courses/content-outline";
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
      <AdminPageHeader
        back={{ href: `/admin/courses/${id}`, label: course.data.name }}
       
        title={type === "question" ? "เพิ่มคำถาม" : "เพิ่มบทเรียน"}
        actions={<ButtonLink href={`/admin/courses/${id}/edit`} variant="secondary"><GearSix aria-hidden size={18} />ตั้งค่าคอร์ส</ButtonLink>}
      />
      <ContentForm key={type} courseId={id} type={type} challenges={options.data.challenges} outline={<ContentOutline courseId={id} items={course.data.contents} />} />
    </>
  );
}
