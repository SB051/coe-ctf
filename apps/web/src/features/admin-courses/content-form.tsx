"use client";
import { WarningCircle } from "@phosphor-icons/react";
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

/** `outline`: rendered under the settings card (the course's other contents). */
export function ContentForm({ courseId, type, content, challenges, outline }: {
  courseId: string; type: "section" | "question"; content?: Content; challenges: ChallengeOption[]; outline?: React.ReactNode;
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

  const headerLabel = isQuestion ? "หัวข้อคำถาม" : "หัวข้อบทเรียน";

  return (
    <form noValidate onSubmit={submit} className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:grid-rows-[auto_1fr]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="overflow-hidden rounded-panel border border-line bg-surface">
          <div className="border-b border-line px-5 pt-5 pb-3 sm:px-6">
            <label htmlFor="content-header" className="mb-1 block text-sm text-ink-2">
              {headerLabel}
              <span className="text-danger"> *</span>
            </label>
            {/* The page's title, edited in place: borderless until hovered or focused. */}
            <input
              id="content-header"
              name="header"
              defaultValue={content?.header}
              maxLength={255}
              required
              aria-invalid={errors.header ? true : undefined}
              aria-describedby={errors.header ? "content-header-error" : undefined}
              placeholder={isQuestion ? "เช่น หา flag จากหน้าเข้าสู่ระบบ" : "เช่น SQL injection แบบ UNION"}
              className="-mx-3 block h-13 w-[calc(100%+1.5rem)] rounded-control border border-transparent bg-transparent px-3 font-display text-2xl font-bold text-ink transition-colors duration-120 ease-snap placeholder:text-ink-2 placeholder:font-semibold hover:border-line-strong focus-visible:border-accent aria-[invalid=true]:border-danger sm:text-3xl"
            />
            {errors.header && (
              <p id="content-header-error" role="alert" className="mt-1 flex items-start gap-1.5 text-sm text-danger">
                <WarningCircle aria-hidden size={16} className="mt-[0.2em] shrink-0" />
                {errors.header}
              </p>
            )}
          </div>
          {isQuestion ? (
            <div className="p-5 sm:p-6">
              <FormField
                label="โจทย์"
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
            </div>
          ) : (
            <RichTextEditor courseId={courseId} defaultValue={content?.content ?? ""} onChange={setHtml} flush />
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-col gap-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <section aria-labelledby="content-settings" className="rounded-panel border border-line bg-surface p-5 sm:p-6">
          <h2 id="content-settings" className="text-lg font-semibold">ตั้งค่า</h2>
          <div className="mt-3 flex flex-col gap-4">
            <FormField label="EXP ที่ได้รับ" hint="ได้ครั้งแรกที่ทำผ่าน" error={errors.exp} required>
              <Input name="exp" type="number" inputMode="numeric" min={1} step={1} defaultValue={content?.exp ?? 10} className="tabular-nums" />
            </FormField>
            <FormField label={isQuestion ? "รายละเอียดคำถาม" : "รายละเอียดบทเรียน"}>
              <Textarea name="headerDescription" defaultValue={content?.headerDescription} rows={3} maxLength={1000} />
            </FormField>
            {!isQuestion && (
              <div className="flex flex-col gap-3">
                {content?.headerImageUrl && (
                  // eslint-disable-next-line @next/next/no-img-element -- signed-URL redirect, not optimisable
                  <img src={content.headerImageUrl} alt="รูปหัวข้อปัจจุบัน" className="aspect-[3/1] w-full rounded-control border border-line object-cover" />
                )}
                <FormField
                  label="รูปภาพหัวข้อบทเรียน"
                  hint={content?.headerImageUrl ? "ไม่เลือกไฟล์ = ใช้รูปเดิม · PNG, JPEG หรือ WebP ไม่เกิน 5 MB" : "PNG, JPEG หรือ WebP ไม่เกิน 5 MB"}
                  error={errors.image}
                >
                  <Input name="image" type="file" accept="image/png,image/jpeg,image/webp" className="py-2" />
                </FormField>
              </div>
            )}
          </div>
        </section>
        {outline}
      </div>

      {/* Last in DOM so stacked layouts and tab order reach every field first; sits under the main column on lg. */}
      <div className="flex flex-wrap justify-end gap-2 lg:col-start-1 lg:row-start-2">
        <ButtonLink href={back} variant="secondary">ยกเลิก</ButtonLink>
        <Button type="submit" loading={busy}>{content ? "บันทึกเนื้อหา" : isQuestion ? "เพิ่มคำถาม" : "เพิ่มบทเรียน"}</Button>
      </div>
    </form>
  );
}
