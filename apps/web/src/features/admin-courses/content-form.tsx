"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, FormField, Input, Select, Textarea, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { errorMessage, imageProblem } from "./logic";
import { RichTextEditor } from "./rich-text-editor";

type Content = {
  id: string; type: "header" | "section" | "question"; header: string; headerDescription: string; exp: number; content: string;
  headerImageUrl: string | null; challenge: { id: string; name: string } | null;
};
type ChallengeOption = { id: string; name: string; category: string | null };

export function ContentForm({ courseId, type, content, challenges }: {
  courseId: string; type: "section" | "question"; content?: Content; challenges: ChallengeOption[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [html, setHtml] = useState(content?.content ?? "");
  const isQuestion = type === "question";
  const back = `/admin/courses/${courseId}`;
  // An existing link stays selectable even if its challenge is now in a running event.
  const current = content?.challenge;
  const options = current && !challenges.some((c) => c.id === current.id) ? [{ ...current, category: null, locked: true }, ...challenges] : challenges;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const get = (k: string) => String(f.get(k) ?? "").trim();
    const image = f.get("image") as File | null;
    const exp = Number(get("exp"));
    const next: Record<string, string> = {};
    if (!get("header")) next.header = isQuestion ? "กรอกหัวข้อคำถาม" : "กรอกหัวข้อบทเรียน";
    if (!Number.isInteger(exp) || exp < 1) next.exp = "EXP ต้องเป็นจำนวนเต็มตั้งแต่ 1 ขึ้นไป";
    if (isQuestion && !get("challengeId")) next.challengeId = "เลือกโจทย์ที่ใช้เป็นคำถาม";
    const imgErr = imageProblem(image);
    if (imgErr) next.image = imgErr;
    setErrors(next);
    if (Object.keys(next).length) return;

    const body = {
      header: get("header"),
      headerDescription: get("headerDescription"),
      exp,
      ...(isQuestion ? { challengeId: get("challengeId") } : { content: html }),
      // No file picked -> field omitted -> the API keeps the current header image.
      ...(!isQuestion && image && image.size > 0 ? { image } : {}),
    };
    setBusy(true);
    const { error } = content
      ? await api.admin.courses({ id: courseId }).contents({ contentId: content.id }).put(body)
      : await api.admin.courses({ id: courseId }).contents.post({ ...body, type });
    setBusy(false);
    if (error) return toast(errorMessage(error), "fault");
    toast(content ? "บันทึกเนื้อหาแล้ว" : isQuestion ? "เพิ่มคำถามแล้ว" : "เพิ่มบทเรียนแล้ว");
    router.push(back);
    router.refresh();
  }

  return (
    <form noValidate onSubmit={submit} className="grid gap-4 sm:grid-cols-[1fr_10rem]">
      <FormField label={isQuestion ? "หัวข้อคำถาม" : "หัวข้อบทเรียน"} error={errors.header} required>
        <Input name="header" defaultValue={content?.header} maxLength={255} />
      </FormField>
      <FormField label="EXP ที่ได้รับ" hint="ได้ครั้งแรกที่ทำผ่าน" error={errors.exp} required>
        <Input name="exp" type="number" inputMode="numeric" min={1} step={1} defaultValue={content?.exp ?? 10} className="tabular-nums" />
      </FormField>
      <FormField label={isQuestion ? "รายละเอียดคำถาม" : "รายละเอียดบทเรียน"} className="sm:col-span-2">
        <Textarea name="headerDescription" defaultValue={content?.headerDescription} rows={2} maxLength={1000} />
      </FormField>

      {isQuestion ? (
        <FormField
          label="โจทย์"
          className="sm:col-span-2"
          error={errors.challengeId}
          required
          hint="เลือกได้เฉพาะโจทย์ที่ไม่อยู่ในการแข่งขัน หรืออยู่เฉพาะในการแข่งขันที่จบแล้ว เพื่อไม่ให้คอร์สเปิดเผยคำตอบหรือคำใบ้ของการแข่งขันที่ยังดำเนินอยู่"
        >
          <Select name="challengeId" defaultValue={current?.id ?? ""}>
            <option value="" disabled>เลือกโจทย์</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.category ? ` · ${c.category}` : ""}
                {"locked" in c ? " (ใช้อยู่ในการแข่งขันที่ยังไม่จบ)" : ""}
              </option>
            ))}
          </Select>
        </FormField>
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:col-span-2">
            {content?.headerImageUrl && (
              // eslint-disable-next-line @next/next/no-img-element -- signed-URL redirect, not optimisable
              <img src={content.headerImageUrl} alt="รูปหัวข้อปัจจุบัน" className="aspect-[3/1] w-full max-w-md rounded-control border border-line object-cover" />
            )}
            <FormField
              label="รูปภาพหัวข้อบทเรียน"
              hint={content?.headerImageUrl ? "ไม่เลือกไฟล์ = ใช้รูปเดิม · PNG, JPEG หรือ WebP ไม่เกิน 5 MB" : "PNG, JPEG หรือ WebP ไม่เกิน 5 MB"}
              error={errors.image}
            >
              <Input name="image" type="file" accept="image/png,image/jpeg,image/webp" className="py-2" />
            </FormField>
          </div>
          <div className="flex flex-col gap-1.5 sm:col-span-2">
            <span className="text-sm font-medium">เนื้อหา</span>
            <RichTextEditor courseId={courseId} defaultValue={content?.content ?? ""} onChange={setHtml} />
          </div>
        </>
      )}

      <div className="flex flex-wrap gap-2 sm:col-span-2">
        <Button type="submit" loading={busy}>{content ? "บันทึกเนื้อหา" : isQuestion ? "เพิ่มคำถาม" : "เพิ่มบทเรียน"}</Button>
        <ButtonLink href={back} variant="ghost">ยกเลิก</ButtonLink>
      </div>
    </form>
  );
}
