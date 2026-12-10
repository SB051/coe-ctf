"use client";
import { ListBullets, MagnifyingGlass, MinusCircle, PencilSimple, Plus, X } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Badge, Button, Dialog, EmptyState, FormField, iconAction, Input, Note, Panel, Select, Table, TBody, Td, Th, THead, Tr, CategoryLabel, useToast } from "@/components/ui";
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
    <div className="grid gap-x-5 gap-y-4 sm:grid-cols-2">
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
      actions={
        !readOnly && (
          <Button size="sm" onClick={() => setAdding(true)}>
            <Plus size={18} aria-hidden />
            เพิ่มโจทย์
          </Button>
        )
      }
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
              <Th className="max-md:hidden">หมวดหมู่</Th>
              <Th numeric>คะแนน</Th>
              <Th numeric className="max-lg:hidden">First blood</Th>
              <Th numeric className="max-lg:hidden">คำใบ้</Th>
              <Th numeric className="max-lg:hidden">ตอบผิด</Th>
              <Th numeric className="max-md:hidden">ทำได้</Th>
              {!readOnly && <Th><span className="sr-only">การจัดการ</span></Th>}
            </tr>
          </THead>
          <TBody>
            {sorted.map((r) => {
              const cat = r.challenge.category?.name;
              return (
                <Tr key={r.id}>
                  <Td className="min-w-40">
                    <span className="font-semibold">{r.challenge.name}</span>
                    <span className="mt-1 flex flex-wrap gap-1 empty:hidden">
                      {r.challenge.hardLevel && <Badge>{levelLabel[r.challenge.hardLevel]}</Badge>}
                      {r.challenge.status !== "active" && <Badge tone="outline">ปิดในคลัง</Badge>}
                    </span>
                  </Td>
                  <Td className="whitespace-nowrap max-md:hidden">{cat ? <CategoryLabel name={cat} /> : <span className="text-ink-2">-</span>}</Td>
                  <Td numeric className="font-display font-bold">{r.successScore}</Td>
                  <Td numeric className="max-lg:hidden">+{r.firstBloodScore}</Td>
                  <Td numeric className="max-lg:hidden">{r.hintScore}</Td>
                  <Td numeric className="max-lg:hidden">{r.failScore}</Td>
                  <Td numeric className="max-md:hidden">{r.solveCount}</Td>
                  {!readOnly && (
                    <Td>
                      <div className="flex justify-end gap-0.5">
                        <Link href={`/admin/events/${eventId}/ledger?ec=${r.id}`} className={iconAction} aria-label={`รายการคะแนนของ ${r.challenge.name}`} title="รายการคะแนน">
                          <ListBullets size={20} aria-hidden />
                        </Link>
                        <button type="button" className={iconAction} aria-label={`แก้คะแนน ${r.challenge.name}`} title="แก้คะแนน" onClick={() => setEditing(r)}>
                          <PencilSimple size={20} aria-hidden />
                        </button>
                        <button type="button" className={iconAction} aria-label={`นำ ${r.challenge.name} ออก`} title="นำออก" onClick={() => setRemoving(r)}>
                          <MinusCircle size={20} aria-hidden />
                        </button>
                      </div>
                    </Td>
                  )}
                </Tr>
              );
            })}
          </TBody>
        </Table>
      )}

      {adding && <AttachDialog eventId={eventId} onClose={() => setAdding(false)} />}
      {editing && <EditScoresDialog eventId={eventId} row={editing} onClose={() => setEditing(null)} />}
      <Dialog
        role="alertdialog"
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
          <Note tone="warn" role="note">
            โจทย์นี้มีการส่งคำตอบหรือเปิดคำใบ้แล้ว {row.transactionCount} รายการ คะแนนใหม่ใช้กับการส่งครั้งถัดไปเท่านั้น
            คะแนนที่บันทึกในตารางคะแนนไปแล้วจะไม่เปลี่ยน
          </Note>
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
  const [cat, setCat] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<Available[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; index?: number; fields: Record<string, string> } | null>(null);

  useEffect(() => {
    void api.admin.events({ id: eventId })["available-challenges"].get().then(({ data }) => setList(data ?? []));
  }, [eventId]);
  const catOf = (c: Available) => c.category?.name ?? "";
  const cats = [...new Set((list ?? []).map(catOf))].sort((a, b) => a.localeCompare(b));
  const needle = q.trim().toLowerCase();
  const shown = cat === null ? [] : (list ?? []).filter((c) => catOf(c) === cat && !picked.some((p) => p.id === c.id) && c.name.toLowerCase().includes(needle)).slice(0, 30);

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
          <Note tone="fault" role="alert">{problem.message}</Note>
        )}
        {picked.map((c, i) => (
          <fieldset key={c.id} className="rounded-control border border-line p-4 pt-1">
            <legend className="flex w-full items-center justify-between gap-2 px-1 font-semibold">
              <span className="truncate">{c.name}</span>
              <button type="button" className={iconAction} aria-label={`เอา ${c.name} ออก`} title="เอาออก" onClick={() => setPicked(picked.filter((p) => p.id !== c.id))}>
                <X size={20} aria-hidden />
              </button>
            </legend>
            <ScoreInputs prefix={`${c.id}.`} values={defaults} errors={problem?.index === i ? problem.fields : undefined} />
          </fieldset>
        ))}
        <FormField label="หมวดหมู่" hint="แสดงเฉพาะโจทย์ที่เปิดใช้และยังไม่อยู่ในการแข่งขันนี้">
          <Select value={cat === null ? "" : `=${cat}`} onChange={(e) => { setCat(e.target.value === "" ? null : e.target.value.slice(1)); setQ(""); }} disabled={!list?.length}>
            <option value="">{list === null ? "กำลังโหลด…" : "เลือกหมวดหมู่"}</option>
            {/* "=" prefix keeps the uncategorised option ("") distinct from the placeholder */}
            {cats.map((c) => <option key={c} value={`=${c}`}>{c || "ไม่มีหมวดหมู่"}</option>)}
          </Select>
        </FormField>
        {cat !== null && (
          <FormField label="ค้นหาโจทย์">
            <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ชื่อโจทย์" icon={<MagnifyingGlass />} />
          </FormField>
        )}
        <ul className="divide-y divide-line rounded-control border border-line">
          {shown.length === 0 && <li className="px-3.5 py-3 text-sm text-ink-2">{list === null ? "กำลังโหลด…" : !list.length ? "ไม่มีโจทย์ที่เพิ่มได้ สร้างโจทย์ในคลังโจทย์ก่อน" : cat === null ? "เลือกหมวดหมู่ก่อน แล้วเลือกโจทย์" : "ไม่พบโจทย์ในหมวดหมู่นี้"}</li>}
          {shown.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setPicked([...picked, c])} className="flex min-h-11 w-full items-center gap-3 px-3.5 py-2 text-left transition-colors duration-120 hover:bg-raised">
                <Plus size={18} aria-hidden className="shrink-0 text-ink-2" />
                <span className="min-w-0 flex-1">{c.name}</span>
                {c.category?.name && <CategoryLabel name={c.category.name} />}
              </button>
            </li>
          ))}
        </ul>
      </form>
    </Dialog>
  );
}
