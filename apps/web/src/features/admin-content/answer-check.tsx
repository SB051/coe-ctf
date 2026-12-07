"use client";
import { CheckCircle } from "@phosphor-icons/react";
import { useState } from "react";
import { Button, FormField, Input, Note } from "@/components/ui";
import { api } from "@/lib/api";
import { apiMessage } from "./list-query";

/** Admin preview: test a submission against the stored answer (sent as POST, never in the URL). */
export function AnswerCheck({ challengeId, answerType }: { challengeId: string; answerType: "flag" | "plaintext" }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const { data, error } = await api.admin.challenges({ id: challengeId }).check.post({
      answer: String(f.get("answer") ?? ""),
      flagPrefix: String(f.get("flagPrefix") ?? "") || undefined,
    });
    setBusy(false);
    if (error || !data) return setResult({ ok: false, text: apiMessage(error, "ตรวจคำตอบไม่สำเร็จ") });
    setResult(data.correct ? { ok: true, text: "ตรงกับคำตอบที่ตั้งไว้ ผู้เล่นที่ส่งคำตอบนี้จะได้คะแนน" } : { ok: false, text: "ไม่ตรงกับคำตอบที่ตั้งไว้" });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" onChange={() => setResult(null)}>
      {answerType === "flag" && (
        <FormField label="prefix ของ flag" hint="ในการแข่งขันใช้ prefix ของงานนั้น">
          <Input name="flagPrefix" defaultValue="flag" className="font-mono" />
        </FormField>
      )}
      <FormField label="คำตอบที่จะทดสอบ" hint={answerType === "flag" ? "ตัวอย่าง: flag{คำตอบ}" : "ตรวจแบบตรงตัว รวมช่องว่าง"}>
        <Input name="answer" className="font-mono" autoComplete="off" spellCheck={false} />
      </FormField>
      <div>
        <Button type="submit" variant="secondary" loading={busy}>
          <CheckCircle size={18} aria-hidden />
          ตรวจคำตอบ
        </Button>
      </div>
      <div aria-live="polite" className="empty:hidden">
        {result && (
          <Note tone={result.ok ? "ok" : "fault"}>
            {result.ok && <strong className="block font-semibold">ถูกต้อง</strong>}
            {result.text}
          </Note>
        )}
      </div>
    </form>
  );
}
