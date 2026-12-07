"use client";
import { ArrowLeft, ArrowRight, CheckCircle, Eye, Flag } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button, buttonClass } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/field";
import { Note } from "@/components/ui/note";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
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

type NavProps = {
  courseId: string;
  page: number;
  prev: number | null;
  next: number | null;
  prevName?: string;
  nextName?: string;
  type: string;
  completed: boolean;
  exp: number;
};

// Two-line prev / next cards (small caption + page title), DESIGN.md reader.
const navCard =
  "flex min-h-16 flex-[1_1_220px] flex-col justify-center gap-0.5 rounded-control border px-4 py-2.5 leading-normal transition-colors duration-120 ease-snap";

/** Previous / next. On a section, "next" completes the page first (idempotent; EXP only once). */
export function PageNav({ courseId, page, prev, next, prevName, nextName, type, completed, exp }: NavProps) {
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
    <nav aria-label="หน้าก่อนและหน้าถัดไป" className="flex flex-col gap-3 border-t border-line pt-4 text-base">
      {blocked && next && <p className="text-sm text-ink-2">ตอบคำถามนี้ให้ถูกก่อนจึงจะไปหน้าถัดไปได้</p>}
      <div className="flex flex-wrap items-center gap-3">
        {prev && (
          <Link href={pageHref(courseId, prev)} className={cn(navCard, "items-start border-line-strong text-ink hover:bg-raised")}>
            <span className="flex items-center gap-1.5 text-sm text-ink-2">
              <ArrowLeft size={16} aria-hidden /> หน้าก่อนหน้า
            </span>
            {prevName && <span className="font-semibold">{prevName}</span>}
          </Link>
        )}
        {next ? (
          <button
            type="button"
            onClick={onNext}
            disabled={blocked || busy}
            aria-busy={busy || undefined}
            className={cn(
              navCard,
              "items-end border-accent-fill bg-accent-fill text-right text-on-accent hover:border-accent-hover hover:bg-accent-hover disabled:pointer-events-none disabled:opacity-50",
            )}
          >
            <span className="flex items-center gap-1.5 text-sm text-on-accent-2">
              {busy && <span aria-hidden className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" />}
              หน้าถัดไป{!isQuestion && !completed && exp > 0 ? ` (+${exp} EXP)` : ""} <ArrowRight size={16} aria-hidden />
            </span>
            {nextName && <span className="font-semibold">{nextName}</span>}
          </button>
        ) : isQuestion ? (
          completed && <Link href={`/courses/${courseId}`} className={buttonClass("secondary", "md", "ml-auto")}>กลับไปหน้าคอร์ส</Link>
        ) : (
          <Button onClick={onNext} loading={busy} disabled={completed} variant={completed ? "secondary" : "primary"} className="ml-auto">
            {completed ? <CheckCircle size={18} aria-hidden /> : <Flag size={18} aria-hidden />} {finishLabel}
          </Button>
        )}
      </div>
    </nav>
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
    <form onSubmit={onSubmit} noValidate>
      <FormField label="คำตอบ" hint={`พิมพ์เฉพาะคำตอบ ไม่ต้องใส่ flag{ } · ตอบถูกได้ ${exp} EXP`} error={error}>
        {/* Input picks up id / aria-* from FormField context; the button sits beside it. */}
        <div className="flex flex-wrap gap-2">
          <div className="min-w-0 flex-[1_1_160px]">
            <Input name="answer" autoComplete="off" spellCheck={false} maxLength={512} className="font-mono" placeholder="เช่น r0b0ts_4re_n0t_4_s3cur1ty" />
          </div>
          <Button type="submit" loading={busy}>
            ส่งคำตอบ
          </Button>
        </div>
      </FormField>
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
      <Note icon>
        <strong className="block font-semibold">คำใบ้</strong>
        {/* Rendered as text, never HTML (B5). */}
        <p className="whitespace-pre-wrap">{hint}</p>
      </Note>
    );
  return (
    <Button variant="secondary" size="sm" loading={busy} onClick={onClick} className="self-start">
      <Eye size={18} aria-hidden /> ดูคำใบ้
    </Button>
  );
}
