"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, FormField, Input, Panel, Select, Textarea, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { dateFields, defaultEventDates, fromInput, problemOf, toInput, type EventRow } from "./utils";

const windows = [
  { title: "ช่วงเผยแพร่", hint: "ช่วงที่การแข่งขันแสดงในรายการและตารางคะแนนสาธารณะ ต้องครอบคลุมช่วงแข่งขัน", start: "publishStartedAt", end: "publishEndedAt" },
  { title: "ช่วงรับสมัคร", hint: "ผู้เล่นเข้าร่วมด้วยรหัส สร้างและเข้าทีมได้ในช่วงนี้", start: "registerStartedAt", end: "registerEndedAt" },
  { title: "ช่วงแข่งขัน", hint: "เปิดหน้าโจทย์และรับคำตอบในช่วงนี้", start: "startedAt", end: "endedAt" },
] as const;

/** Create (no `event`) or edit. Dates are entered in Bangkok time and saved exactly as typed (fix B-30). */
export function EventForm({ event, readOnly, now }: { event?: EventRow; readOnly?: boolean; now?: number }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Record<string, string>>({});
  // `now` comes from the server so SSR and hydration render the same defaults.
  const dates = event ?? defaultEventDates(new Date(now ?? 0));

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const str = (k: string) => String(f.get(k) ?? "").trim();
    const missing: Record<string, string> = {};
    for (const k of ["code", "name", "flagPrefix", ...dateFields]) if (!str(k)) missing[k] = "กรอกช่องนี้";
    if (Object.keys(missing).length) {
      setFields(missing);
      return setError("กรอกข้อมูลที่จำเป็นให้ครบ");
    }
    const body = {
      code: str("code"),
      name: str("name"),
      description: String(f.get("description") ?? ""),
      type: str("type") as "solo" | "team",
      flagPrefix: str("flagPrefix"),
      ...(event ? { status: str("status") as "active" | "deleted" } : {}),
      ...Object.fromEntries(dateFields.map((k) => [k, fromInput(str(k))])),
    } as Parameters<typeof api.admin.events.post>[0];
    setBusy(true);
    setError(null);
    setFields({});
    const res = event ? await api.admin.events({ id: event.id }).put(body) : await api.admin.events.post(body);
    setBusy(false);
    if (res.error) {
      const p = problemOf(res.error);
      setFields(p.fields);
      return setError(p.message);
    }
    toast(event ? "บันทึกการแข่งขันแล้ว" : "สร้างการแข่งขันแล้ว");
    if (event) router.refresh();
    else router.push(`/admin/events/${res.data.id}/challenges`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      {error && (
        <p role="alert" className="rounded-control border border-danger/60 bg-danger/10 px-3 py-2 text-sm text-danger">
          {error}
        </p>
      )}
      <fieldset disabled={readOnly} className="contents">
        <Panel title="ข้อมูลการแข่งขัน">
          <div className="grid gap-4 md:grid-cols-2">
            <FormField label="ชื่อการแข่งขัน" required error={fields.name}>
              <Input name="name" defaultValue={event?.name} maxLength={256} />
            </FormField>
            <FormField label="รหัสเข้าร่วม" required error={fields.code} hint="ผู้เล่นพิมพ์รหัสนี้เพื่อเข้าร่วม ตัวพิมพ์เล็กใหญ่มีผล">
              <Input name="code" defaultValue={event?.code} maxLength={256} className="font-mono" autoComplete="off" />
            </FormField>
            <FormField label="ประเภท" required error={fields.type}>
              <Select name="type" defaultValue={event?.type ?? "solo"}>
                <option value="solo">เดี่ยว</option>
                <option value="team">ทีม</option>
              </Select>
            </FormField>
            <FormField label="คำนำหน้า flag" required error={fields.flagPrefix} hint="เช่น CoE แล้วคำตอบจะอยู่ในรูป CoE{...}">
              <Input name="flagPrefix" defaultValue={event?.flagPrefix ?? "CoE"} maxLength={64} className="font-mono" autoComplete="off" />
            </FormField>
            {event && (
              <FormField label="สถานะ" error={fields.status} hint="ปิดใช้งานแล้วผู้เล่นจะไม่เห็นการแข่งขันนี้">
                <Select name="status" defaultValue={event.status}>
                  <option value="active">ใช้งาน</option>
                  <option value="deleted">ปิดใช้งาน</option>
                </Select>
              </FormField>
            )}
            <FormField label="รายละเอียด" error={fields.description} className="md:col-span-2">
              <Textarea name="description" defaultValue={event?.description} rows={4} />
            </FormField>
          </div>
        </Panel>

        <Panel title="ช่วงเวลา" description="เวลาประเทศไทย (UTC+7)">
          <div className="flex flex-col gap-5">
            {windows.map((w) => (
              <fieldset key={w.title} className="grid gap-4 md:grid-cols-2">
                <legend className="mb-2 text-sm text-ink-2">
                  <span className="font-medium text-ink">{w.title}</span> · {w.hint}
                </legend>
                <FormField label="เริ่ม" required error={fields[w.start]}>
                  <Input type="datetime-local" name={w.start} defaultValue={toInput(dates[w.start])} />
                </FormField>
                <FormField label="สิ้นสุด" required error={fields[w.end]}>
                  <Input type="datetime-local" name={w.end} defaultValue={toInput(dates[w.end])} />
                </FormField>
              </fieldset>
            ))}
          </div>
        </Panel>
      </fieldset>
      {!readOnly && (
        <div className="flex justify-end">
          <Button type="submit" loading={busy}>
            {event ? "บันทึก" : "สร้างการแข่งขัน"}
          </Button>
        </div>
      )}
    </form>
  );
}
