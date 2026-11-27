"use client";
import { ArrowLeft, ArrowRight, CheckCircle, Eye, Flag } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { apiMessage } from "./errors";

const pageHref = (courseId: string, page: number) => `/courses/${courseId}/pages/${page}`;

/** Enrol, then go straight into the course (Q3: legacy bounced back to the catalog). */
export function EnrollButton({ courseId, size = "md", label = "ลงทะเบียนเรียน" }: { courseId: string; size?: "sm" | "md"; label?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function onClick() {
    setBusy(true);
    const { error } = await api.courses({ id: courseId }).enroll.post();
    if (error) {
      setBusy(false);
      return toast(apiMessage(error, "ลงทะเบียนไม่สำเร็จ ลองใหม่อีกครั้ง"), "fault");
    }
    toast("ลงทะเบียนเรียนแล้ว");
    router.push(`/courses/${courseId}/learn`);
  }
  return (
    <Button size={size} loading={busy} onClick={onClick}>
      {label}
    </Button>
  );
}

/** Saves the resume point once the page is on screen (a POST, never a side effect of the GET). */
export function SavePosition({ courseId, page }: { courseId: string; page: number }) {
  useEffect(() => {
    void api.courses({ id: courseId }).pages({ page }).position.post();
  }, [courseId, page]);
  return null;
}

type NavProps = { courseId: string; page: number; prev: number | null; next: number | null; type: string; completed: boolean; exp: number };

/** Previous / next. On a section, "next" completes the page first (idempotent; EXP only once). */
export function PageNav({ courseId, page, prev, next, type, completed, exp }: NavProps) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const isQuestion = type === "question";
  const blocked = isQuestion && !completed;

  async function onNext() {
    if (isQuestion) return next && router.push(pageHref(courseId, next));
    setBusy(true);
    const { data, error } = await api.courses({ id: courseId }).pages({ page }).complete.post();
    if (error) {
      setBusy(false);
      return toast(apiMessage(error), "fault");
    }
    if (data.awardedExp > 0) toast(`เรียนจบหน้านี้แล้ว ได้รับ ${data.awardedExp} EXP`);
    if (data.next) router.push(pageHref(courseId, data.next));
    else {
      setBusy(false);
      router.refresh();
    }
  }

  const finishLabel = completed ? "เรียนจบแล้ว" : "เรียนจบคอร์ส";
  return (
    <div className="flex flex-col gap-3">
      {blocked && next && <p className="text-sm text-ink-2">ตอบคำถามนี้ให้ถูกก่อนจึงจะไปหน้าถัดไปได้</p>}
      <div className="flex items-center justify-between gap-3">
        {prev ? (
          <Link href={pageHref(courseId, prev)} className={buttonClass("secondary")}>
            <ArrowLeft size={18} aria-hidden /> ก่อนหน้า
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Button onClick={onNext} loading={busy} disabled={blocked}>
            {!isQuestion && !completed && exp > 0 ? `ถัดไป (+${exp} EXP)` : "ถัดไป"} <ArrowRight size={18} aria-hidden />
          </Button>
        ) : isQuestion ? (
          completed && <Link href={`/courses/${courseId}`} className={buttonClass("secondary")}>กลับไปหน้าคอร์ส</Link>
        ) : (
          <Button onClick={onNext} loading={busy} disabled={completed} variant={completed ? "secondary" : "primary"}>
            {completed ? <CheckCircle size={18} aria-hidden /> : <Flag size={18} aria-hidden />} {finishLabel}
          </Button>
        )}
      </div>
    </div>
  );
}

export function AnswerForm({ courseId, page, exp }: { courseId: string; page: number; exp: number }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const answer = String(new FormData(form).get("answer") ?? "");
    if (!answer.trim()) return setError("พิมพ์คำตอบก่อนส่ง");
    setBusy(true);
    setError(undefined);
    const { data, error: err } = await api.courses({ id: courseId }).pages({ page }).answer.post({ answer });
    setBusy(false);
    if (err) return toast(apiMessage(err, "ส่งคำตอบไม่สำเร็จ ลองใหม่อีกครั้ง"), "fault");
    if (!data.correct) return setError("คำตอบยังไม่ถูก ตรวจตัวพิมพ์เล็กใหญ่แล้วลองอีกครั้ง");
    form.reset();
    toast(data.awardedExp > 0 ? `ส่งคำตอบแล้ว ถูกต้อง ได้รับ ${data.awardedExp} EXP` : "ส่งคำตอบแล้ว ถูกต้อง");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3 sm:flex-row sm:items-start" noValidate>
      <FormField label="คำตอบ" hint={`พิมพ์เฉพาะคำตอบ ไม่ต้องใส่ flag{ } · ตอบถูกได้ ${exp} EXP`} error={error} className="flex-1">
        <Input name="answer" autoComplete="off" spellCheck={false} maxLength={512} className="font-mono" placeholder="เช่น r0b0ts_4re_n0t_4_s3cur1ty" />
      </FormField>
      <Button type="submit" loading={busy} className="sm:mt-7">
        ส่งคำตอบ
      </Button>
    </form>
  );
}

export function HintButton({ courseId, page }: { courseId: string; page: number }) {
  const toast = useToast();
  const [hint, setHint] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function onClick() {
    setBusy(true);
    const { data, error } = await api.courses({ id: courseId }).pages({ page }).hint.get();
    setBusy(false);
    if (error) return toast(apiMessage(error, "โหลดคำใบ้ไม่สำเร็จ"), "fault");
    setHint(data.hint);
  }
  if (hint !== null)
    return (
      <div className="rounded-control border border-line bg-raised px-4 py-3">
        <p className="text-xs font-medium text-ink-2">คำใบ้</p>
        {/* Rendered as text, never HTML (B5). */}
        <p className="mt-1 whitespace-pre-wrap">{hint}</p>
      </div>
    );
  return (
    <Button variant="ghost" size="sm" loading={busy} onClick={onClick} className="self-start">
      <Eye size={18} aria-hidden /> ดูคำใบ้
    </Button>
  );
}
