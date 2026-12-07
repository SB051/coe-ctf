"use client";
import { PencilSimple, Plus } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, FormField, iconAction, Input, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { apiMessage } from "./list-query";

/** Create (no `category`) or rename a category in a dialog. */
export function CategoryDialog({ category }: { category?: { id: string; name: string } }) {
  const router = useRouter();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    if (!name) return setError("กรอกชื่อหมวดหมู่");
    if (name.length > 50) return setError("ชื่อหมวดหมู่ต้องไม่เกิน 50 ตัวอักษร");
    setBusy(true);
    const { error } = category ? await api.admin.categories({ id: category.id }).put({ name }) : await api.admin.categories.post({ name });
    setBusy(false);
    if (error) return setError(apiMessage(error));
    setOpen(false);
    toast(category ? "บันทึกหมวดหมู่แล้ว" : "สร้างหมวดหมู่แล้ว");
    router.refresh();
  }

  const title = category ? "แก้ไขหมวดหมู่" : "สร้างหมวดหมู่";
  const show = () => (setError(undefined), setOpen(true));
  return (
    <>
      {category ? (
        <button type="button" className={iconAction} aria-label={`แก้ไข ${category.name}`} title="แก้ไข" onClick={show}>
          <PencilSimple size={20} aria-hidden />
        </button>
      ) : (
        <Button onClick={show}>
          <Plus size={18} aria-hidden />
          สร้างหมวดหมู่
        </Button>
      )}
      <Dialog open={open} onClose={() => setOpen(false)} title={title}>
        {open && (
          <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
            <FormField label="ชื่อหมวดหมู่" hint="ไม่เกิน 50 ตัวอักษร ห้ามซ้ำกับหมวดหมู่อื่น" error={error} required>
              <Input name="name" defaultValue={category?.name} maxLength={50} autoFocus />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setOpen(false)}>ยกเลิก</Button>
              <Button type="submit" loading={busy}>{category ? "บันทึก" : "สร้างหมวดหมู่"}</Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
