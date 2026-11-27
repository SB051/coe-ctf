"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, FormField, Input, Select, Textarea, useToast } from "@/components/ui";
import { api } from "@/lib/api";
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
    <form onSubmit={onSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
      {errors.form && (
        <p role="alert" className="rounded-control border border-danger/60 bg-danger/10 px-3 py-2 text-sm text-danger sm:col-span-2">{errors.form}</p>
      )}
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
      <FormField label="รายละเอียดโจทย์" className="sm:col-span-2">
        <Textarea name="description" defaultValue={challenge?.description} rows={6} />
      </FormField>
      <FormField label="คำใบ้" hint="ผู้เล่นเปิดดูได้ในการแข่งขัน อาจถูกหักคะแนนตามที่ตั้งไว้" className="sm:col-span-2">
        <Textarea name="hint" defaultValue={challenge?.hint} rows={3} />
      </FormField>
      <FormField label="รูปแบบคำตอบ">
        <Select name="answerType" defaultValue={challenge?.answerType ?? "flag"}>
          <option value="flag">flag (PREFIX{"{คำตอบ}"})</option>
          <option value="plaintext">ข้อความตรงตัว</option>
        </Select>
      </FormField>
      <FormField label="คำตอบ" hint="แบบ flag ใส่เฉพาะข้อความในวงเล็บปีกกา ตรวจแบบตรงตัวทุกตัวอักษร" error={errors.answer} required>
        <Input name="answer" defaultValue={challenge?.answer} maxLength={512} className="font-mono" autoComplete="off" spellCheck={false} />
      </FormField>
      <FormField label="ลิงก์โจทย์" hint="เว็บหรือเซิร์ฟเวอร์ของโจทย์ ถ้ามี" className="sm:col-span-2">
        <Input name="challengeUrl" defaultValue={challenge?.challengeUrl} type="url" inputMode="url" className="font-mono" />
      </FormField>
      <FormField label="แนบไฟล์" hint="เลือกได้หลายไฟล์ ไฟล์ละไม่เกิน 50 MB ผู้เล่นจะได้ไฟล์เป็นการดาวน์โหลดเสมอ" className="sm:col-span-2">
        <Input name="files" type="file" multiple className="py-1.5 file:mr-3 file:rounded-control file:border-0 file:bg-raised file:px-3 file:py-1" />
      </FormField>
      <div className="sm:col-span-2">
        <Button type="submit" loading={busy}>{challenge ? "บันทึกโจทย์" : "สร้างโจทย์"}</Button>
      </div>
    </form>
  );
}
