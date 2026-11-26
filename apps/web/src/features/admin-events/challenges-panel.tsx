"use client";
import { Warning } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Badge, Button, Dialog, EmptyState, FormField, Input, Panel, Table, TBody, Td, Th, THead, Tr, categoryChannel, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { problemOf, type EventChallengeRow } from "./utils";

type Scores = { firstBloodScore: number; successScore: number; hintScore: number; failScore: number };
const defaults: Scores = { successScore: 100, firstBloodScore: 0, hintScore: 0, failScore: 0 };
const scoreFields = [
  { key: "successScore", label: "คะแนนเมื่อทำได้", hint: "ทุกคนที่ตอบถูกได้คะแนนนี้ (0 ขึ้นไป)" },
  { key: "firstBloodScore", label: "โบนัส first blood", hint: "ผู้ทำได้คนแรกได้คะแนนสำเร็จ + โบนัส first blood (0 ขึ้นไป)" },
  { key: "hintScore", label: "คะแนนเมื่อเปิดคำใบ้", hint: "ใส่ค่าติดลบไปเลย เช่น -20 หักครั้งเดียวต่อคนหรือทีม" },
  { key: "failScore", label: "คะแนนเมื่อตอบผิด", hint: "ใส่ค่าติดลบไปเลย เช่น -5 หักทุกครั้งที่ตอบผิด" },
] as const;

const levelLabel = { easy: "ง่าย", medium: "ปานกลาง", hard: "ยาก" } as const;

function ScoreInputs({ prefix, values, errors }: { prefix: string; values: Scores; errors?: Record<string, string> }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {scoreFields.map((f) => (
        <FormField key={f.key} label={f.label} hint={f.hint} error={errors?.[f.key]} required>
          <Input type="number" step={1} inputMode="numeric" name={`${prefix}${f.key}`} defaultValue={values[f.key]} className="tabular-nums" />
        </FormField>
      ))}
    </div>
  );
}
const readScores = (f: FormData, prefix: string): Scores =>
  Object.fromEntries(scoreFields.map(({ key }) => [key, Math.trunc(Number(f.get(`${prefix}${key}`)) || 0)])) as Scores;

export function ChallengesPanel({ eventId, rows, readOnly }: { eventId: string; rows: EventChallengeRow[]; readOnly?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<EventChallengeRow | null>(null);
  const [removing, setRemoving] = useState<EventChallengeRow | null>(null);
  const [busy, setBusy] = useState(false);

  // Channel color = category position by name (DESIGN.md: same color everywhere).
  const cats = useMemo(() => [...new Set(rows.map((r) => r.challenge.category?.name ?? ""))].sort(), [rows]);
  const sorted = useMemo(
    () => [...rows].sort((a, b) => (a.challenge.category?.name ?? "").localeCompare(b.challenge.category?.name ?? "") || a.challenge.name.localeCompare(b.challenge.name)),
    [rows],
  );

  async function remove() {
    if (!removing) return;
    setBusy(true);
    const { error } = await api.admin.events({ id: eventId }).challenges({ ecId: removing.id }).delete();
    setBusy(false);
    if (error) return toast(problemOf(error).message, "fault");
    setRemoving(null);
    toast("นำโจทย์ออกแล้ว");
    router.refresh();
  }

  return (
    <Panel
      title="โจทย์ในการแข่งขัน"
      description={`${rows.length} โจทย์ · ผู้ทำได้คนแรกได้คะแนนสำเร็จ + โบนัส first blood`}
      actions={!readOnly && <Button size="sm" onClick={() => setAdding(true)}>เพิ่มโจทย์</Button>}
      flush
    >
      {rows.length === 0 ? (
        <EmptyState
          title="ยังไม่มีโจทย์ในงานนี้"
          description="เพิ่มโจทย์จากคลังโจทย์ แล้วกำหนดคะแนนของแต่ละข้อ"
          action={!readOnly && <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>เพิ่มโจทย์</Button>}
        />
      ) : (
        <Table caption="โจทย์ในการแข่งขัน">
          <THead>
            <tr>
              <Th>โจทย์</Th>
              <Th>หมวดหมู่</Th>
              <Th numeric>คะแนน</Th>
              <Th numeric>First blood</Th>
              <Th numeric>คำใบ้</Th>
              <Th numeric>ตอบผิด</Th>
              <Th numeric>ทำได้</Th>
              <Th><span className="sr-only">การจัดการ</span></Th>
            </tr>
          </THead>
          <TBody>
            {sorted.map((r) => {
              const cat = r.challenge.category?.name;
              return (
                <Tr key={r.id}>
                  <Td className="min-w-48">
                    <span className="font-medium">{r.challenge.name}</span>
                    <span className="mt-0.5 flex gap-1">
                      {r.challenge.hardLevel && <Badge>{levelLabel[r.challenge.hardLevel]}</Badge>}
                      {r.challenge.status !== "active" && <Badge tone="warn">ปิดในคลัง</Badge>}
                    </span>
                  </Td>
                  <Td>{cat ? <Badge tone={categoryChannel(cats.indexOf(cat))}>{cat}</Badge> : <span className="text-ink-2">-</span>}</Td>
                  <Td numeric>{r.successScore}</Td>
                  <Td numeric>+{r.firstBloodScore}</Td>
                  <Td numeric>{r.hintScore}</Td>
                  <Td numeric>{r.failScore}</Td>
                  <Td numeric>{r.solveCount}</Td>
                  <Td>
                    <div className="flex justify-end gap-1">
                      {!readOnly && (
                        <>
                          <Link href={`/admin/events/${eventId}/ledger?ec=${r.id}`} className="inline-flex h-9 items-center rounded-control px-2 text-sm whitespace-nowrap text-ink underline-offset-2 hover:underline">
                            รายการคะแนน
                          </Link>
                          <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>แก้คะแนน</Button>
                          <Button size="sm" variant="ghost" className="text-fault" onClick={() => setRemoving(r)}>นำออก</Button>
                        </>
                      )}
                    </div>
                  </Td>
                </Tr>
              );
            })}
          </TBody>
        </Table>
      )}

      {adding && <AttachDialog eventId={eventId} onClose={() => setAdding(false)} />}
      {editing && <EditScoresDialog eventId={eventId} row={editing} onClose={() => setEditing(null)} />}
      <Dialog
        open={!!removing}
        onClose={() => setRemoving(null)}
        title="นำโจทย์ออกจากการแข่งขัน"
        description={removing ? `ผู้เล่นจะไม่เห็นและส่งคำตอบ "${removing.challenge.name}" ไม่ได้อีก คะแนนที่ได้ไปแล้วยังคงอยู่ เพิ่มกลับมาภายหลังได้` : undefined}
        actions={
          <>
            <Button variant="secondary" onClick={() => setRemoving(null)}>ยกเลิก</Button>
            <Button variant="danger" loading={busy} onClick={remove}>นำโจทย์ออก</Button>
          </>
        }
      />
    </Panel>
  );
}

function EditScoresDialog({ eventId, row, onClose }: { eventId: string; row: EventChallengeRow; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const formId = `scores-${row.id}`;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const { error } = await api.admin.events({ id: eventId }).challenges({ ecId: row.id }).put(readScores(new FormData(e.currentTarget), ""));
    setBusy(false);
    if (error) {
      const p = problemOf(error);
      setErrors(p.fields);
      if (!Object.keys(p.fields).length) toast(p.message, "fault");
      return;
    }
    toast("บันทึกคะแนนแล้ว");
    onClose();
    router.refresh();
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={`แก้คะแนน: ${row.challenge.name}`}
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>ยกเลิก</Button>
          <Button type="submit" form={formId} loading={busy}>บันทึก</Button>
        </>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {row.transactionCount > 0 && (
          <p role="note" className="flex gap-2 rounded-control border border-warn-ink/40 bg-signal/15 px-3 py-2 text-sm text-warn-ink">
            <Warning size={18} className="mt-0.5 shrink-0" />
            <span>
              โจทย์นี้มีการส่งคำตอบหรือเปิดคำใบ้แล้ว {row.transactionCount} รายการ คะแนนใหม่ใช้กับการส่งครั้งถัดไปเท่านั้น
              คะแนนที่บันทึกในตารางคะแนนไปแล้วจะไม่เปลี่ยน
            </span>
          </p>
        )}
        <ScoreInputs prefix="" values={row} errors={errors} />
      </form>
    </Dialog>
  );
}

type Available = { id: string; name: string; category: { name: string } | null };

function AttachDialog({ eventId, onClose }: { eventId: string; onClose: () => void }) {
  const router = useRouter();
  const toast = useToast();
  const [list, setList] = useState<Available[] | null>(null);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Available[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; index?: number; fields: Record<string, string> } | null>(null);

  useEffect(() => {
    void api.admin.events({ id: eventId })["available-challenges"].get().then(({ data }) => setList(data ?? []));
  }, [eventId]);
  const needle = q.trim().toLowerCase();
  const shown = (list ?? []).filter((c) => !picked.some((p) => p.id === c.id) && `${c.name} ${c.category?.name ?? ""}`.toLowerCase().includes(needle)).slice(0, 30);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!picked.length) return setProblem({ message: "เลือกโจทย์อย่างน้อย 1 ข้อ", fields: {} });
    const f = new FormData(e.currentTarget);
    setBusy(true);
    const { error } = await api.admin.events({ id: eventId }).challenges.post({ items: picked.map((c) => ({ challengeId: c.id, ...readScores(f, `${c.id}.`) })) });
    setBusy(false);
    if (error) return setProblem(problemOf(error));
    toast(`เพิ่มโจทย์แล้ว ${picked.length} ข้อ`);
    onClose();
    router.refresh();
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title="เพิ่มโจทย์จากคลัง"
      description="ผู้ทำได้คนแรกได้คะแนนสำเร็จ + โบนัส first blood"
      actions={
        <>
          <Button variant="secondary" onClick={onClose}>ยกเลิก</Button>
          <Button type="submit" form="attach-form" loading={busy}>เพิ่มโจทย์ {picked.length > 0 && `(${picked.length})`}</Button>
        </>
      }
    >
      <form id="attach-form" onSubmit={onSubmit} noValidate className="flex max-h-[60vh] flex-col gap-4 overflow-y-auto">
        {problem && problem.index === undefined && (
          <p role="alert" className="rounded-control border border-fault/40 bg-fault/6 px-3 py-2 text-sm text-fault">{problem.message}</p>
        )}
        {picked.map((c, i) => (
          <fieldset key={c.id} className="rounded-panel border border-line p-3">
            <legend className="flex w-full items-center justify-between gap-2 px-1 text-sm font-medium">
              <span className="truncate">{c.name}</span>
              <Button size="sm" variant="ghost" onClick={() => setPicked(picked.filter((p) => p.id !== c.id))}>เอาออก</Button>
            </legend>
            <ScoreInputs prefix={`${c.id}.`} values={defaults} errors={problem?.index === i ? problem.fields : undefined} />
          </fieldset>
        ))}
        <FormField label="ค้นหาโจทย์" hint="แสดงเฉพาะโจทย์ที่เปิดใช้และยังไม่อยู่ในการแข่งขันนี้">
          <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ชื่อโจทย์หรือหมวดหมู่" />
        </FormField>
        <ul className="divide-y divide-line rounded-control border border-line">
          {shown.length === 0 && <li className="px-3 py-3 text-sm text-ink-2">{list === null ? "กำลังโหลด…" : list.length ? "ไม่พบโจทย์ที่ตรงกับคำค้น" : "ไม่มีโจทย์ที่เพิ่มได้ สร้างโจทย์ในคลังโจทย์ก่อน"}</li>}
          {shown.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setPicked([...picked, c])} className="flex min-h-11 w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-paper">
                <span>{c.name}</span>
                <span className="text-xs text-ink-2">{c.category?.name ?? ""}</span>
              </button>
            </li>
          ))}
        </ul>
      </form>
    </Dialog>
  );
}
