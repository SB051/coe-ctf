"use client";
import { Plus, Trash, UserMinus } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Dialog, FormField, iconAction, Input, Note, Panel, Table, TBody, Td, Th, THead, Tr, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { UserPicker } from "./user-picker";
import { UserCell } from "./user-cell";
import { problemOf, userLabel, type TeamRow } from "./utils";

export function CreateTeamForm({ eventId }: { eventId: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const name = String(new FormData(form).get("name") ?? "").trim();
    if (!name) return setError("ตั้งชื่อทีม");
    setBusy(true);
    const { data, error } = await api.admin.teams.post({ eventId, name });
    setBusy(false);
    if (error) return setError(problemOf(error).message);
    setError(undefined);
    toast("สร้างทีมแล้ว");
    router.push(`/admin/teams/${data.id}`);
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-wrap items-end gap-3">
      <FormField label="ชื่อทีมใหม่" error={error} className="min-w-0 flex-1 basis-56">
        <Input name="name" maxLength={255} />
      </FormField>
      <Button type="submit" loading={busy}>
        <Plus size={20} aria-hidden />
        สร้างทีม
      </Button>
    </form>
  );
}

/** Admin team page: rename, delete/recover, add/remove members. Bypasses registration windows. */
export function TeamEditor({ team }: { team: TeamRow }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [nameError, setNameError] = useState<string>();
  const [confirm, setConfirm] = useState<"delete" | null>(null);
  const t = api.admin.teams({ id: team.id });

  async function run(p: Promise<{ error: { value: unknown } | null }>, msg: string) {
    setBusy(true);
    const { error } = await p;
    setBusy(false);
    if (error) {
      toast(problemOf(error).message, "fault");
      return false;
    }
    toast(msg);
    router.refresh();
    return true;
  }

  async function rename(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const name = String(f.get("name") ?? "").trim();
    if (!name) return setNameError("ตั้งชื่อทีม");
    setNameError(undefined);
    await run(t.put({ name, organizationName: String(f.get("organizationName") ?? "").trim() }), "บันทึกทีมแล้ว");
  }

  const deleted = team.status === "deleted";
  return (
    <div className="flex flex-col gap-6">
      {deleted && (
        <Note tone="warn" role="note">
          ทีมนี้ถูกลบ จึงไม่แสดงในตารางคะแนน กู้คืนเพื่อให้กลับมาแสดง
        </Note>
      )}
      <Panel
        title="ข้อมูลทีม"
        actions={
          deleted ? (
            <Button size="sm" variant="secondary" loading={busy} onClick={() => run(t.recover.post(), "กู้คืนทีมแล้ว")}>กู้คืนทีม</Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setConfirm("delete")}>
              <Trash size={18} aria-hidden />
              ลบทีม
            </Button>
          )
        }
      >
        <form onSubmit={rename} noValidate className="grid gap-x-5 gap-y-4 md:grid-cols-2">
          <FormField label="ชื่อทีม" required error={nameError}>
            <Input name="name" defaultValue={team.name} maxLength={255} />
          </FormField>
          <FormField label="สังกัด" hint="ไม่บังคับ">
            <Input name="organizationName" defaultValue={team.organizationName} maxLength={255} />
          </FormField>
          <div className="flex justify-end md:col-span-2">
            <Button type="submit" loading={busy}>บันทึก</Button>
          </div>
        </form>
      </Panel>

      <Panel title="สมาชิก" description={`${team.members.length} คน · ผู้ใช้อยู่ได้ทีมเดียวต่อการแข่งขัน`} flush>
        <div className="border-b border-line p-5 sm:p-6">
          <UserPicker label="เพิ่มสมาชิก" exclude={team.members.map((m) => m.userId)} onPick={(u) => run(t.members.post({ userId: u.id }), "เพิ่มสมาชิกแล้ว")} />
        </div>
        {team.members.length === 0 ? (
          <p className="px-5 py-6 text-ink-2 sm:px-6">ยังไม่มีสมาชิก เพิ่มจากช่องค้นหาด้านบน</p>
        ) : (
          <Table caption="สมาชิกในทีม">
            <THead>
              <tr>
                <Th>สมาชิก</Th>
                <Th className="max-sm:hidden">เข้าทีมเมื่อ</Th>
                <Th><span className="sr-only">การจัดการ</span></Th>
              </tr>
            </THead>
            <TBody>
              {team.members.map((m) => (
                <Tr key={m.userId}>
                  <Td className="min-w-48">
                    <UserCell name={userLabel(m.user)} sub={m.user.username ?? m.user.email}>
                      {m.userId === team.createdById && <Badge tone="outline">หัวหน้าทีม</Badge>}
                    </UserCell>
                  </Td>
                  <Td className="text-sm whitespace-nowrap text-ink-2 tabular-nums max-sm:hidden">{formatDateTime(m.joinedAt)}</Td>
                  <Td>
                    {m.userId !== team.createdById && (
                      <div className="flex justify-end">
                        <button
                          type="button"
                          className={iconAction}
                          aria-label={`นำ ${userLabel(m.user)} ออกจากทีม`}
                          title="นำออก"
                          disabled={busy}
                          onClick={() => run(t.members({ userId: m.userId }).delete(), "นำสมาชิกออกแล้ว")}
                        >
                          <UserMinus size={20} aria-hidden />
                        </button>
                      </div>
                    )}
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Panel>

      <Dialog
        role="alertdialog"
        open={confirm === "delete"}
        onClose={() => setConfirm(null)}
        title="ลบทีม"
        description={`"${team.name}" จะหายจากตารางคะแนน รายการคะแนนเดิมยังอยู่ กู้คืนภายหลังได้`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setConfirm(null)}>ยกเลิก</Button>
            <Button variant="danger" loading={busy} onClick={async () => (await run(t.delete(), "ลบทีมแล้ว")) && setConfirm(null)}>ลบทีม</Button>
          </>
        }
      />
    </div>
  );
}

export function DeleteTxButton({ eventId, txId, who }: { eventId: string; txId: string; who: string }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const formId = `del-${txId}`;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const reason = String(new FormData(e.currentTarget).get("reason") ?? "").trim();
    if (reason.length < 3) return setError("ระบุเหตุผลอย่างน้อย 3 ตัวอักษร");
    setBusy(true);
    const { error } = await api.admin.events({ id: eventId }).transactions({ txId }).delete({ reason });
    setBusy(false);
    if (error) return setError(problemOf(error).message);
    setOpen(false);
    toast("ลบรายการคะแนนแล้ว");
    router.refresh();
  }

  return (
    <>
      <div className="flex justify-end">
        <button type="button" className={iconAction} aria-label={`ลบรายการของ ${who}`} title="ลบรายการ" onClick={() => setOpen(true)}>
          <Trash size={20} aria-hidden />
        </button>
      </div>
      <Dialog
        role="alertdialog"
        open={open}
        onClose={() => setOpen(false)}
        title="ลบรายการคะแนน"
        description={`ลบรายการของ ${who} ถาวร ถ้าเป็นการตอบถูก ผู้เล่นจะส่งคำตอบข้อนี้ได้อีก และ first blood จะไม่ย้ายไปคนถัดไป ระบบบันทึกผู้ลบ เวลา และเหตุผลไว้`}
        actions={
          <>
            <Button variant="secondary" onClick={() => setOpen(false)}>ยกเลิก</Button>
            <Button type="submit" form={formId} variant="danger" loading={busy}>ลบรายการ</Button>
          </>
        }
      >
        <form id={formId} onSubmit={onSubmit} noValidate>
          <FormField label="เหตุผล" required error={error}>
            <Input name="reason" maxLength={500} autoComplete="off" />
          </FormField>
        </form>
      </Dialog>
    </>
  );
}
