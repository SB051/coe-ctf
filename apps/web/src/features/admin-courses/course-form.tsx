"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, FormField, Input, Select, Textarea, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { errorMessage, imageProblem } from "./logic";

type Option = { id: string; name: string; status?: string };
type Course = {
  id: string; name: string; description: string; level: string; ownerId: string; typeId: string;
  status: "active" | "deleted"; coverUrl: string | null;
};

export function CourseForm({ course, types, owners }: { course?: Course; types: Option[]; owners: Option[] }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Active types, plus the course's current type even if it was deactivated later.
  const typeOptions = types.filter((t) => t.status === "active" || t.id === course?.typeId);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const cover = f.get("cover") as File | null;
    const next: Record<string, string> = {};
    if (!get("name")) next.name = "กรอกชื่อคอร์ส";
    if (!get("description")) next.description = "กรอกรายละเอียดคอร์ส";
    if (!get("level")) next.level = "กรอกระดับ เช่น beginner";
    if (!get("ownerId")) next.ownerId = "เลือกเจ้าของคอร์ส";
    if (!get("typeId")) next.typeId = "เลือกประเภทคอร์ส";
    const imgErr = imageProblem(cover);
    if (imgErr) next.cover = imgErr;
    setErrors(next);
    if (Object.keys(next).length) return;

    const body = {
      name: get("name"), description: get("description"), level: get("level"), ownerId: get("ownerId"), typeId: get("typeId"),
      // Only send a cover when a new file was picked; the API keeps the old one otherwise.
      ...(cover && cover.size > 0 ? { cover } : {}),
    };
    setBusy(true);
    const { data, error } = course
      ? await api.admin.courses({ id: course.id }).put({ ...body, status: get("status") === "deleted" ? "deleted" : "active" })
      : await api.admin.courses.post(body);
    setBusy(false);
    if (error || !data) return toast(errorMessage(error), "fault");
    toast(course ? "บันทึกคอร์สแล้ว" : "สร้างคอร์สแล้ว");
    router.push(`/admin/courses/${data.id}`);
    router.refresh();
  }

  return (
    <form noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
      <FormField label="ชื่อคอร์ส" error={errors.name} required className="sm:col-span-2">
        <Input name="name" defaultValue={course?.name} maxLength={255} />
      </FormField>
      <FormField label="รายละเอียด" error={errors.description} required className="sm:col-span-2">
        <Textarea name="description" defaultValue={course?.description} rows={4} />
      </FormField>
      <FormField label="ระดับ" hint="ข้อความอิสระ เช่น beginner, intermediate" error={errors.level} required>
        <Input name="level" defaultValue={course?.level} maxLength={100} />
      </FormField>
      <FormField label="ประเภทคอร์ส" error={errors.typeId} required>
        <Select name="typeId" defaultValue={course?.typeId ?? ""}>
          <option value="" disabled>เลือกประเภท</option>
          {typeOptions.map((t) => (
            <option key={t.id} value={t.id}>{t.name}{t.status === "active" ? "" : " (ปิดใช้งาน)"}</option>
          ))}
        </Select>
      </FormField>
      <FormField label="เจ้าของคอร์ส" hint="เลือกได้เฉพาะผู้ดูแลระบบ" error={errors.ownerId} required>
        <Select name="ownerId" defaultValue={course?.ownerId ?? ""}>
          <option value="" disabled>เลือกเจ้าของ</option>
          {owners.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
      </FormField>
      {course && (
        <FormField label="สถานะ" hint="คอร์สที่ปิดใช้งานจะไม่แสดงให้ผู้เรียน">
          <Select name="status" defaultValue={course.status}>
            <option value="active">เปิดใช้งาน</option>
            <option value="deleted">ปิดใช้งาน</option>
          </Select>
        </FormField>
      )}
      <div className="flex flex-col gap-3 sm:col-span-2">
        {course?.coverUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- signed-URL redirect, not optimisable
          <img src={course.coverUrl} alt="รูปปกปัจจุบัน" className="aspect-video w-full max-w-xs rounded-control border border-line object-cover" />
        )}
        <FormField
          label="รูปภาพคอร์ส"
          hint={course?.coverUrl ? "ไม่เลือกไฟล์ = ใช้รูปเดิม · PNG, JPEG หรือ WebP ไม่เกิน 5 MB" : "PNG, JPEG หรือ WebP ไม่เกิน 5 MB"}
          error={errors.cover}
        >
          <Input name="cover" type="file" accept="image/png,image/jpeg,image/webp" className="py-2" />
        </FormField>
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-5 sm:col-span-2">
        <ButtonLink href={course ? `/admin/courses/${course.id}` : "/admin/courses"} variant="secondary">ยกเลิก</ButtonLink>
        <Button type="submit" loading={busy}>{course ? "บันทึกคอร์ส" : "สร้างคอร์ส"}</Button>
      </div>
    </form>
  );
}
