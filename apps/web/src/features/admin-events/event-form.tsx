"use client";
import { FloppyDisk, User, Users, WarningCircle } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, ButtonLink, FormField, Input, Note, Panel, Select, Textarea, useToast } from "@/components/ui";
import { eventStatus } from "@/features/play/lib";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/format";
import { dateFields, defaultEventDates, eventPhase, fromInput, problemOf, toInput, typeLabel, type EventRow } from "./utils";

const types = [
  { value: "solo", label: "แข่งเดี่ยว", hint: "คะแนนเป็นของแต่ละคน", icon: User },
  { value: "team", label: "แข่งเป็นทีม", hint: "ผู้เล่นสร้างหรือเข้าร่วมทีม คะแนนรวมเป็นของทีม", icon: Users },
] as const;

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

  const card = "flex min-h-11 flex-1 basis-48 cursor-pointer items-start gap-3 rounded-control border border-line bg-surface px-4 py-3.5 transition-colors duration-120 has-checked:border-accent-fill has-checked:bg-selected";
  return (
    <form onSubmit={onSubmit} noValidate className={cn("flex flex-col gap-6", event && "lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start")}>
      {error && (
        <Note tone="fault" role="alert" className="lg:col-span-2">
          {error}
        </Note>
      )}
      <fieldset disabled={readOnly} className="contents">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="ข้อมูลทั่วไป" description="ผู้เล่นเห็นชื่อและรายละเอียดในหน้าการแข่งขัน">
            <div className="grid gap-x-5 gap-y-4 md:grid-cols-2">
              <FormField label="ชื่อการแข่งขัน" required error={fields.name} className="md:col-span-2">
                <Input name="name" defaultValue={event?.name} maxLength={256} />
              </FormField>
              <FormField label="รหัสเข้าร่วม" required error={fields.code} hint="ผู้เล่นพิมพ์รหัสนี้เพื่อเข้าร่วม ตัวพิมพ์เล็กใหญ่มีผล">
                <Input name="code" defaultValue={event?.code} maxLength={256} className="font-mono tracking-[0.08em]" autoComplete="off" />
              </FormField>
              <FormField label="คำนำหน้า flag" required error={fields.flagPrefix} hint="เช่น CoE แล้วคำตอบจะอยู่ในรูป CoE{...}">
                <Input name="flagPrefix" defaultValue={event?.flagPrefix ?? "CoE"} maxLength={64} className="font-mono" autoComplete="off" />
              </FormField>
              <FormField label="รายละเอียด" error={fields.description} className="md:col-span-2">
                <Textarea name="description" defaultValue={event?.description} rows={4} />
              </FormField>
            </div>
          </Panel>

          <Panel title="รูปแบบ">
            <fieldset aria-describedby={fields.type ? "type-error" : undefined}>
              <legend className="sr-only">ประเภทการแข่งขัน</legend>
              <div className="flex flex-wrap gap-2.5">
                {types.map((t) => (
                  <label key={t.value} className={card}>
                    <input type="radio" name="type" value={t.value} defaultChecked={(event?.type ?? "solo") === t.value} className="mt-0.5 size-5 shrink-0 accent-accent-fill" />
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 font-semibold">
                        <t.icon size={18} aria-hidden />
                        {t.label}
                      </span>
                      <span className="block text-sm text-ink-2">{t.hint}</span>
                    </span>
                  </label>
                ))}
              </div>
              {fields.type && (
                <p id="type-error" role="alert" className="mt-1.5 flex items-start gap-1.5 text-sm text-danger">
                  <WarningCircle aria-hidden size={16} className="mt-[0.2em] shrink-0" />
                  {fields.type}
                </p>
              )}
            </fieldset>
          </Panel>

          <Panel title="ช่วงเวลา" description="เวลาประเทศไทย (UTC+7)">
            <div className="flex flex-col">
              {windows.map((w, i) => (
                <div key={w.title} className={cn(i > 0 && "mt-5 border-t border-line pt-5")}>
                <fieldset className="grid gap-x-5 gap-y-4 md:grid-cols-2">
                  <legend className="mb-4 flex flex-col gap-0.5">
                    <span className="font-semibold">{w.title}</span>
                    <span className="text-sm text-ink-2">{w.hint}</span>
                  </legend>
                  <FormField label="เริ่ม" required error={fields[w.start]}>
                    <Input type="datetime-local" name={w.start} defaultValue={toInput(dates[w.start])} className="tabular-nums" />
                  </FormField>
                  <FormField label="สิ้นสุด" required error={fields[w.end]}>
                    <Input type="datetime-local" name={w.end} defaultValue={toInput(dates[w.end])} className="tabular-nums" />
                  </FormField>
                </fieldset>
                </div>
              ))}
            </div>
          </Panel>

          {!readOnly && (
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <ButtonLink href="/admin/events" variant="ghost">ยกเลิก</ButtonLink>
              <Button type="submit" loading={busy}>
                <FloppyDisk size={20} aria-hidden />
                {event ? "บันทึก" : "สร้างการแข่งขัน"}
              </Button>
            </div>
          )}
        </div>

        {event && <StatusCard event={event} now={now} error={fields.status} />}
      </fieldset>
    </form>
  );
}

/** `now` is the server's request time; without it the phase badge is left out. */
function StatusCard({ event, now, error }: { event: EventRow; now?: number; error?: string }) {
  const st = now === undefined ? null : eventStatus(eventPhase(event, now));
  return (
    <Panel title="สถานะ" actions={event.status === "deleted" ? <Badge>ปิดใช้งาน</Badge> : st && <Badge tone={st.tone}>{st.label}</Badge>}>
      <dl className="-mt-1">
        {[
          ["ประเภท", `แข่ง${typeLabel[event.type]}`],
          ["สร้างเมื่อ", formatDateTime(event.createdAt)],
          ["แก้ไขล่าสุด", formatDateTime(event.updatedAt)],
        ].map(([k, v], i) => (
          <div key={k} className={cn("flex min-h-11 items-center justify-between gap-4", i > 0 && "border-t border-line")}>
            <dt className="text-ink-2">{k}</dt>
            <dd className="text-right tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
      <FormField label="การใช้งาน" error={error} hint="ปิดใช้งานแล้วผู้เล่นจะไม่เห็นการแข่งขันนี้" className="mt-4 border-t border-line pt-4">
        <Select name="status" defaultValue={event.status}>
          <option value="active">ใช้งาน</option>
          <option value="deleted">ปิดใช้งาน</option>
        </Select>
      </FormField>
    </Panel>
  );
}
