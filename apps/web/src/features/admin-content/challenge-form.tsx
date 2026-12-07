"use client";
import { FloppyDisk } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, FormField, Input, Note, Panel, Select, Textarea, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { fileInput } from "./list-parts";
import { apiMessage } from "./list-query";

type Challenge = {
  id: string; name: string; description: string; categoryId: string | null; hardLevel: string | null;
  hint: string; answer: string; answerType: "flag" | "plaintext"; challengeUrl: string;
  category: { id: string; name: string; status: string } | null;
};
type Errors = Partial<Record<"name" | "categoryId" | "answer" | "form", string>>;

/** Create (no `challenge`) or edit a challenge. Files picked here are added on save. */
export function ChallengeForm({ challenge, categories }: { challenge?: Challenge; categories: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  // An edited challenge may sit in a category that was deleted since; keep it selectable.
  const choices = challenge?.category && !categories.some((c) => c.id === challenge.category!.id)
    ? [...categories, { id: challenge.category.id, name: `${challenge.category.name} (ลบแล้ว)` }]
    : categories;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const f = new FormData(formEl);
    const s = (k: string) => String(f.get(k) ?? "");
    const next: Errors = {};
    if (!s("name").trim()) next.name = "กรอกชื่อโจทย์";
    if (!s("categoryId")) next.categoryId = "เลือกหมวดหมู่";
    if (!s("answer")) next.answer = "กรอกคำตอบ";
    setErrors(next);
    if (Object.keys(next).length) return;
    const files = f.getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
    const body = {
      name: s("name"), description: s("description"), categoryId: s("categoryId"),
      hardLevel: s("hardLevel") as "" | "easy" | "medium" | "hard", hint: s("hint"), answer: s("answer"),
      answerType: s("answerType") as "flag" | "plaintext", challengeUrl: s("challengeUrl"),
      ...(files.length ? { files } : {}),
    };
    setBusy(true);
    const { data, error } = challenge ? await api.admin.challenges({ id: challenge.id }).put(body) : await api.admin.challenges.post(body);
    setBusy(false);
    if (error || !data) return setErrors({ form: apiMessage(error) });
    toast(challenge ? "บันทึกโจทย์แล้ว" : "สร้างโจทย์แล้ว");
    if (challenge) {
      (formEl.elements.namedItem("files") as HTMLInputElement).value = "";
      router.refresh();
    } else router.push(`/admin/challenges/${data.id}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {errors.form && <Note tone="fault" role="alert">{errors.form}</Note>}
      <Panel title="ข้อมูลโจทย์">
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
          <FormField label="ชื่อโจทย์" error={errors.name} required className="sm:col-span-2">
            <Input name="name" defaultValue={challenge?.name} maxLength={256} />
          </FormField>
          <FormField label="หมวดหมู่" error={errors.categoryId} required>
            <Select name="categoryId" defaultValue={challenge?.categoryId ?? ""}>
              <option value="">เลือกหมวดหมู่</option>
              {choices.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </FormField>
          <FormField label="ระดับความยาก">
            <Select name="hardLevel" defaultValue={challenge?.hardLevel ?? ""}>
              <option value="">ไม่ระบุ</option>
              <option value="easy">ง่าย</option>
              <option value="medium">ปานกลาง</option>
              <option value="hard">ยาก</option>
            </Select>
          </FormField>
          <FormField label="รายละเอียดโจทย์" hint="ผู้เล่นเห็นในหน้าต่างโจทย์" className="sm:col-span-2">
            <Textarea name="description" defaultValue={challenge?.description} rows={6} />
          </FormField>
          <FormField label="ลิงก์โจทย์" hint="เว็บหรือเซิร์ฟเวอร์ของโจทย์ ถ้ามี" className="sm:col-span-2">
            <Input name="challengeUrl" defaultValue={challenge?.challengeUrl} type="url" inputMode="url" className="font-mono" />
          </FormField>
        </div>
      </Panel>
      <Panel title="คำตอบ" description="แบบ flag ใส่เฉพาะข้อความในวงเล็บปีกกา ตรวจแบบตรงตัวทุกตัวอักษร">
        <div className="grid gap-x-5 gap-y-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)]">
          <FormField label="รูปแบบคำตอบ">
            <Select name="answerType" defaultValue={challenge?.answerType ?? "flag"}>
              <option value="flag">flag (PREFIX{"{คำตอบ}"})</option>
              <option value="plaintext">ข้อความตรงตัว</option>
            </Select>
          </FormField>
          <FormField label="คำตอบ" error={errors.answer} required>
            <Input name="answer" defaultValue={challenge?.answer} maxLength={512} className="font-mono" autoComplete="off" spellCheck={false} />
          </FormField>
        </div>
      </Panel>
      <Panel title="คำใบ้" description="ผู้เล่นเปิดดูได้ในการแข่งขัน อาจถูกหักคะแนนตามที่ตั้งไว้">
        <FormField label="ข้อความคำใบ้">
          <Textarea name="hint" defaultValue={challenge?.hint} rows={3} />
        </FormField>
      </Panel>
      <Panel title="แนบไฟล์" description={challenge ? "ไฟล์ที่เลือกจะถูกเพิ่มเมื่อบันทึก" : undefined}>
        <FormField label="เลือกไฟล์" hint="เลือกได้หลายไฟล์ ไฟล์ละไม่เกิน 50 MB ผู้เล่นจะได้ไฟล์เป็นการดาวน์โหลดเสมอ">
          <Input name="files" type="file" multiple className={fileInput} />
        </FormField>
      </Panel>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <ButtonLink href="/admin/challenges" variant="ghost">ยกเลิก</ButtonLink>
        <Button type="submit" loading={busy}>
          <FloppyDisk size={18} aria-hidden />
          {challenge ? "บันทึกโจทย์" : "สร้างโจทย์"}
        </Button>
      </div>
    </form>
  );
}
