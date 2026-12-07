"use client";
import { Trash } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, iconAction, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { apiMessage } from "./list-query";

const kinds = {
  categories: { noun: "หมวดหมู่", del: (id: string) => api.admin.categories({ id }).delete(), rec: (id: string) => api.admin.categories({ id }).recover.post() },
  challenges: { noun: "โจทย์", del: (id: string) => api.admin.challenges({ id }).delete(), rec: (id: string) => api.admin.challenges({ id }).recover.post() },
  organizations: { noun: "หน่วยงาน", del: (id: string) => api.admin.organizations({ id }).delete(), rec: (id: string) => api.admin.organizations({ id }).recover.post() },
  media: { noun: "ไฟล์สื่อ", del: (id: string) => api.admin.media({ id }).delete(), rec: (id: string) => api.admin.media({ id }).recover.post() },
};

/** Soft delete (with confirm) or recover button for one row. `labelled` shows a text button (page headers) instead of the row icon. */
export function StatusAction({ kind, id, name, status, labelled }: { kind: keyof typeof kinds; id: string; name: string; status: string; labelled?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const k = kinds[kind];

  async function run(action: "del" | "rec") {
    setBusy(true);
    const { error } = await k[action](id);
    setBusy(false);
    setOpen(false);
    if (error) return toast(apiMessage(error, "ทำรายการไม่สำเร็จ ลองใหม่อีกครั้ง"), "fault");
    toast(action === "del" ? `ลบ${k.noun}แล้ว` : `กู้คืน${k.noun}แล้ว`);
    router.refresh();
  }

  if (status !== "active")
    return (
      <Button size={labelled ? "md" : "sm"} variant="secondary" loading={busy} onClick={() => run("rec")} aria-label={labelled ? undefined : `กู้คืน ${name}`}>
        กู้คืน
      </Button>
    );
  return (
    <>
      {labelled ? (
        <Button variant="secondary" onClick={() => setOpen(true)}>
          <Trash size={18} aria-hidden />
          ลบ{k.noun}
        </Button>
      ) : (
        <button type="button" className={iconAction} aria-label={`ลบ ${name}`} title="ลบ" onClick={() => setOpen(true)}>
          <Trash size={20} aria-hidden />
        </button>
      )}
      <Dialog
        open={open}
        role="alertdialog"
        onClose={() => setOpen(false)}
        title={`ลบ${k.noun}`}
        description={`ลบ "${name}" ใช่ไหม รายการจะถูกซ่อนและกู้คืนได้ภายหลัง`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              ยกเลิก
            </Button>
            <Button variant="danger" loading={busy} onClick={() => run("del")}>
              ลบ{k.noun}
            </Button>
          </>
        }
      />
    </>
  );
}
