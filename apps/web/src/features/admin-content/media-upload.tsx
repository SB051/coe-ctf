"use client";
import { LinkSimple, UploadSimple } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, iconAction, Input, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { fileInput } from "./list-parts";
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
    <form onSubmit={onSubmit} className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-7 text-center">
      <UploadSimple size={32} aria-hidden className="text-ink-2" />
      <p className="font-semibold">อัปโหลดรูปภาพ</p>
      <p className="-mt-2 text-sm text-ink-2">PNG, JPEG, WebP หรือ GIF ไม่เกิน 5 MB ทุกคนที่มีลิงก์เปิดรูปได้</p>
      <Input name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="เลือกรูปภาพ" className={`max-w-md ${fileInput}`} />
      <Button type="submit" loading={busy}>
        <UploadSimple size={18} aria-hidden />
        อัปโหลด
      </Button>
    </form>
  );
}

/** Copies the absolute public URL for pasting into markdown. */
export function CopyUrl({ path, name }: { path: string; name: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      className={iconAction}
      aria-label={`คัดลอกลิงก์ ${name}`}
      title="คัดลอกลิงก์"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(new URL(path, window.location.origin).toString());
          toast("คัดลอกลิงก์แล้ว");
        } catch {
          toast("คัดลอกไม่สำเร็จ คัดลอกลิงก์จากช่องด้วยตนเอง", "fault");
        }
      }}
    >
      <LinkSimple size={20} aria-hidden />
    </button>
  );
}
