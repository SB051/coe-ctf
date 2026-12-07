"use client";
import { Plus, UserMinus } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Dialog, EmptyState, FormField, iconAction, Panel, Select, Table, TBody, Td, Th, THead, Tr, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { UserPicker } from "./user-picker";
import { UserCell } from "./user-cell";
import { problemOf, roleLabel, userLabel, type RoleRow, type UserOption } from "./utils";

type Kind = keyof typeof roleLabel;

export function RolesPanel({ eventId, rows, readOnly }: { eventId: string; rows: RoleRow[]; readOnly?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [picked, setPicked] = useState<UserOption | null>(null);
  const [kind, setKind] = useState<Kind>("competitor");
  const [busy, setBusy] = useState(false);
  const [revoking, setRevoking] = useState<RoleRow | null>(null);
  const ev = api.admin.events({ id: eventId });

  async function done(error: { value: unknown } | null, msg: string) {
    setBusy(false);
    if (error) return toast(problemOf(error).message, "fault");
    toast(msg);
    router.refresh();
  }
  async function assign() {
    if (!picked) return;
    setBusy(true);
    const { error } = await ev.roles.post({ userId: picked.id, role: kind });
    if (!error) setPicked(null);
    await done(error, "กำหนดบทบาทแล้ว");
  }
  async function change(r: RoleRow, role: Kind) {
    setBusy(true);
    await done((await ev.roles({ roleId: r.id }).put({ role })).error, "เปลี่ยนบทบาทแล้ว");
  }
  async function revoke() {
    if (!revoking) return;
    setBusy(true);
    const { error } = await ev.roles({ roleId: revoking.id }).delete();
    setRevoking(null);
    await done(error, "ถอนสิทธิ์แล้ว");
  }

  return (
    <div className="flex flex-col gap-6">
      {!readOnly && (
        <Panel title="เพิ่มผู้ใช้เข้าการแข่งขัน" description="เพิ่มได้โดยไม่ต้องใช้รหัสและนอกช่วงรับสมัคร ผู้ร่วมจัดดูหน้าจัดการของงานนี้ได้แต่แก้ไขไม่ได้">
          <div className="grid items-start gap-x-5 gap-y-4 md:grid-cols-[1fr_14rem]">
            {picked ? (
              <div className="flex flex-col gap-1.5">
                <span className="text-label font-semibold">ผู้ใช้</span>
                <div className="flex min-h-11 items-center justify-between gap-2 rounded-control border border-line-strong bg-paper py-1 pr-1 pl-2">
                  <UserCell name={userLabel(picked)} sub={picked.username ?? picked.email} />
                  <Button size="sm" variant="ghost" onClick={() => setPicked(null)}>เปลี่ยน</Button>
                </div>
              </div>
            ) : (
              <UserPicker label="ผู้ใช้" onPick={setPicked} exclude={rows.map((r) => r.userId)} />
            )}
            <FormField label="บทบาท">
              <Select value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
                <option value="competitor">ผู้แข่งขัน</option>
                <option value="contributor">ผู้ร่วมจัด</option>
              </Select>
            </FormField>
          </div>
          <div className="mt-4 flex justify-end">
            <Button onClick={assign} loading={busy} disabled={!picked}>
              <Plus size={20} aria-hidden />
              กำหนดบทบาท
            </Button>
          </div>
        </Panel>
      )}

      <Panel title="ผู้ใช้ในการแข่งขัน" description={`${rows.length} คน`} flush>
        {rows.length === 0 ? (
          <EmptyState title="ยังไม่มีผู้เข้าร่วม" description="ผู้เล่นจะปรากฏเมื่อเข้าร่วมด้วยรหัส หรือเพิ่มจากด้านบน" />
        ) : (
          <Table caption="บทบาทในการแข่งขัน">
            <THead>
              <tr>
                <Th>ผู้ใช้</Th>
                <Th>บทบาท</Th>
                {!readOnly && <Th><span className="sr-only">การจัดการ</span></Th>}
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => (
                <Tr key={r.id}>
                  <Td className="min-w-48">
                    <UserCell name={userLabel(r.user)} sub={r.user.username ?? r.user.email} />
                  </Td>
                  <Td>
                    {readOnly ? (
                      <Badge tone={r.role === "contributor" ? "outline" : "neutral"}>{roleLabel[r.role]}</Badge>
                    ) : (
                      <Select aria-label={`บทบาทของ ${userLabel(r.user)}`} value={r.role} disabled={busy} onChange={(e) => change(r, e.target.value as Kind)} className="min-w-36 sm:w-44">
                        <option value="competitor">ผู้แข่งขัน</option>
                        <option value="contributor">ผู้ร่วมจัด</option>
                      </Select>
                    )}
                  </Td>
                  {!readOnly && (
                    <Td>
                      <div className="flex justify-end">
                        <button type="button" className={iconAction} aria-label={`ถอนสิทธิ์ ${userLabel(r.user)}`} title="ถอนสิทธิ์" onClick={() => setRevoking(r)}>
                          <UserMinus size={20} aria-hidden />
                        </button>
                      </div>
                    </Td>
                  )}
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Panel>

      <Dialog
        role="alertdialog"
        open={!!revoking}
        onClose={() => setRevoking(null)}
        title="ถอนสิทธิ์ผู้ใช้"
        description={revoking ? `${userLabel(revoking.user)} จะออกจากการแข่งขันนี้ คะแนนที่ได้ไปแล้วยังอยู่ในตารางคะแนน` : undefined}
        actions={
          <>
            <Button variant="secondary" onClick={() => setRevoking(null)}>ยกเลิก</Button>
            <Button variant="danger" loading={busy} onClick={revoke}>ถอนสิทธิ์</Button>
          </>
        }
      />
    </div>
  );
}
