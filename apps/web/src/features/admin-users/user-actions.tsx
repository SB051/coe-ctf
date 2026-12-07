"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { apiError, type Status } from "./logic";

type Pending = "suspend" | "reset" | null;

/** Suspend / recover / reset password for one user. The admin's own account gets none of these. */
export function UserActions({ user, isSelf }: { user: { id: string; name: string; username: string | null; status: Status }; isSelf: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [confirm, setConfirm] = useState<Pending>(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState<string | null>(null);
  const who = user.name || user.username || "ผู้ใช้";
  const self = api.admin.accounts({ id: user.id });

  async function run(action: "suspend" | "recover" | "reset", done: string) {
    setBusy(true);
    const res = action === "reset" ? await self["reset-password"].post() : await self[action].post();
    setBusy(false);
    setConfirm(null);
    if (res.error) return toast(apiError(res.error).message, "fault");
    if (action === "reset") setPassword((res.data as { password: string }).password);
    else toast(done);
    router.refresh();
  }

  if (isSelf)
    return <p className="text-label text-ink-2">นี่คือบัญชีของคุณ ระงับบัญชีหรือรีเซ็ตรหัสผ่านของตัวเองจากหน้านี้ไม่ได้</p>;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {user.status === "active" ? (
          <Button variant="secondary" onClick={() => setConfirm("suspend")}>ระงับบัญชี</Button>
        ) : (
          <Button variant="secondary" loading={busy} onClick={() => run("recover", "กู้คืนบัญชีแล้ว")}>กู้คืนบัญชี</Button>
        )}
        <Button variant="secondary" onClick={() => setConfirm("reset")}>รีเซ็ตรหัสผ่าน</Button>
      </div>

      {/* Only the open dialog is mounted: ui/Dialog uses a fixed id="dialog-title" (see docs/requests/admin-users.md). */}
      {confirm === "suspend" && (
        <Dialog
          open
          role="alertdialog"
          onClose={() => setConfirm(null)}
          title={`ระงับบัญชี “${who}”?`}
          description="ผู้ใช้จะถูกออกจากระบบทันทีและเข้าสู่ระบบไม่ได้จนกว่าจะกู้คืนบัญชี คะแนนและประวัติยังอยู่"
          actions={
            <>
              <Button variant="secondary" onClick={() => setConfirm(null)}>ยกเลิก</Button>
              <Button variant="danger" loading={busy} onClick={() => run("suspend", "ระงับบัญชีแล้ว")}>ระงับบัญชี</Button>
            </>
          }
        />
      )}
      {confirm === "reset" && (
        <Dialog
          open
          onClose={() => setConfirm(null)}
          title={`รีเซ็ตรหัสผ่านของ “${who}”?`}
          description="ระบบจะสร้างรหัสผ่านใหม่แบบสุ่มและแสดงให้เห็นครั้งเดียว รหัสผ่านเดิมใช้ไม่ได้อีก และผู้ใช้จะถูกออกจากระบบทุกอุปกรณ์"
          actions={
            <>
              <Button variant="secondary" onClick={() => setConfirm(null)}>ยกเลิก</Button>
              <Button loading={busy} onClick={() => run("reset", "")}>รีเซ็ตรหัสผ่าน</Button>
            </>
          }
        />
      )}
      {password !== null && (
        <Dialog
          open
          onClose={() => setPassword(null)}
          title="รีเซ็ตรหัสผ่านแล้ว"
          description="คัดลอกรหัสผ่านนี้ส่งให้ผู้ใช้ตอนนี้ ปิดหน้าต่างนี้แล้วจะดูอีกไม่ได้ แนะนำให้ผู้ใช้เปลี่ยนรหัสผ่านหลังเข้าสู่ระบบ"
          actions={
            <>
              <Button
                variant="secondary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(password ?? "");
                    toast("คัดลอกรหัสผ่านแล้ว");
                  } catch {
                    toast("คัดลอกไม่สำเร็จ เลือกข้อความแล้วคัดลอกเอง", "fault");
                  }
                }}
              >
                คัดลอกรหัสผ่าน
              </Button>
              <Button onClick={() => setPassword(null)}>ปิด</Button>
            </>
          }
        >
          <p className="rounded-control border border-line-strong bg-paper px-4 py-3 font-mono text-lg tracking-wide break-all select-all">{password}</p>
        </Dialog>
      )}
    </div>
  );
}
