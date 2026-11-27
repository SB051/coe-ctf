"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { apiMessage } from "./list-query";

const kinds = {
  categories: { noun: "หมวดหมู่", del: (id: string) => api.admin.categories({ id }).delete(), rec: (id: string) => api.admin.categories({ id }).recover.post() },
  challenges: { noun: "โจทย์", del: (id: string) => api.admin.challenges({ id }).delete(), rec: (id: string) => api.admin.challenges({ id }).recover.post() },
  organizations: { noun: "หน่วยงาน", del: (id: string) => api.admin.organizations({ id }).delete(), rec: (id: string) => api.admin.organizations({ id }).recover.post() },
  media: { noun: "ไฟล์สื่อ", del: (id: string) => api.admin.media({ id }).delete(), rec: (id: string) => api.admin.media({ id }).recover.post() },
};

/** Soft delete (with confirm) or recover button for one row. */
export function StatusAction({ kind, id, name, status }: { kind: keyof typeof kinds; id: string; name: string; status: string }) {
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
      <Button size="sm" variant="secondary" loading={busy} onClick={() => run("rec")}>
        กู้คืน
      </Button>
    );
  return (
    <>
      <Button size="sm" variant="ghost" className="text-danger" onClick={() => setOpen(true)}>
        ลบ
      </Button>
      <Dialog
        open={open}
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
