"use client";
import { useState } from "react";
import { Badge, Button, FormField, Input } from "@/components/ui";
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
    setResult(data.correct ? { ok: true, text: "ถูกต้อง" } : { ok: false, text: "ไม่ถูกต้อง" });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" onChange={() => setResult(null)}>
      {answerType === "flag" && (
        <FormField label="prefix ของ flag" hint="ในการแข่งขันใช้ prefix ของงานนั้น">
          <Input name="flagPrefix" defaultValue="flag" className="font-mono" />
        </FormField>
      )}
      <FormField label="คำตอบที่จะทดสอบ" hint={answerType === "flag" ? "ตัวอย่าง: flag{คำตอบ}" : "ตรวจแบบตรงตัว รวมช่องว่าง"}>
        <Input name="answer" className="font-mono" autoComplete="off" spellCheck={false} />
      </FormField>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="secondary" loading={busy}>ตรวจคำตอบ</Button>
        <span aria-live="polite">{result && <Badge tone={result.ok ? "accent" : "danger"}>{result.text}</Badge>}</span>
      </div>
    </form>
  );
}
