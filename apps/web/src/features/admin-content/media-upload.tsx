"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Input, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { apiMessage } from "./list-query";

const MAX = 5 * 1024 * 1024;

/** Upload one image to the media library (validated again on the server by content). */
export function MediaUpload() {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const image = new FormData(formEl).get("image");
    if (!(image instanceof File) || image.size === 0) return toast("เลือกรูปภาพก่อนอัปโหลด", "fault");
    if (image.size > MAX) return toast("รูปภาพต้องมีขนาดไม่เกิน 5 MB", "fault");
    setBusy(true);
    const { error } = await api.admin.media.post({ image });
    setBusy(false);
    if (error) return toast(apiMessage(error, "เกิดข้อผิดพลาดในการอัปโหลดรูปภาพ"), "fault");
    formEl.reset();
    toast("อัปโหลดรูปภาพแล้ว");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-2 sm:flex-row sm:items-center">
      <Input name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="เลือกรูปภาพ" className="py-1.5 file:mr-3 file:rounded-control file:border-0 file:bg-raised file:px-3 file:py-1 sm:w-80" />
      <Button type="submit" loading={busy}>อัปโหลดรูปภาพ</Button>
    </form>
  );
}

/** Copies the absolute public URL for pasting into markdown. */
export function CopyUrl({ path }: { path: string }) {
  const toast = useToast();
  return (
    <Button
      size="sm"
      variant="ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(new URL(path, window.location.origin).toString());
          toast("คัดลอกลิงก์แล้ว");
        } catch {
          toast("คัดลอกไม่สำเร็จ คัดลอกลิงก์จากช่องด้วยตนเอง", "fault");
        }
      }}
    >
      คัดลอกลิงก์
    </Button>
  );
}
