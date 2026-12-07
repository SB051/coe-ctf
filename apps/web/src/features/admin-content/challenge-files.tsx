"use client";
import { DownloadSimple, File, Paperclip, Trash, UploadSimple } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, EmptyState, iconAction, Input, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { fileInput } from "./list-parts";
import { apiMessage, formatSize } from "./list-query";

type Resource = { id: string; fileName: string; size: number; createdAt: Date | string };

/** File manager for one challenge: list, upload more, download, delete (legacy view_file_challenge). */
export function ChallengeFiles({ challengeId, files }: { challengeId: string; files: Resource[] }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<Resource | null>(null);

  async function upload(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const picked = new FormData(formEl).getAll("files").filter((x): x is File => x instanceof File && x.size > 0);
    if (!picked.length) return toast("เลือกไฟล์ก่อนอัปโหลด", "fault");
    setBusy(true);
    const { error } = await api.admin.challenges({ id: challengeId }).files.post({ files: picked });
    setBusy(false);
    if (error) return toast(apiMessage(error, "อัปโหลดไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง"), "fault");
    formEl.reset(); // no re-upload on refresh (legacy BUG-4)
    toast(`อัปโหลดไฟล์แล้ว ${picked.length} ไฟล์`);
    router.refresh();
  }

  async function remove() {
    if (!target) return;
    setBusy(true);
    const { error } = await api.admin.challenges({ id: challengeId }).files({ fileId: target.id }).delete();
    setBusy(false);
    setTarget(null);
    if (error) return toast(apiMessage(error, "ลบไฟล์ไม่สำเร็จ ลองใหม่อีกครั้ง"), "fault");
    toast("ลบไฟล์แล้ว");
    router.refresh();
  }

  return (
    <>
      {files.length === 0 ? (
        <EmptyState icon={Paperclip} title="ยังไม่มีไฟล์แนบ" description="อัปโหลดไฟล์ที่ผู้เล่นต้องใช้ทำโจทย์ เช่น zip หรือ pcap" />
      ) : (
        <ul aria-label="ไฟล์ของโจทย์" className="px-2 sm:px-3">
          {files.map((f) => (
            <li key={f.id} className="flex min-h-14 items-center gap-3 border-t border-line py-2 pl-2 first:border-t-0">
              <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg bg-raised text-ink-2">
                <File size={20} />
              </span>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate font-mono text-label" title={f.fileName}>{f.fileName}</span>
                <span className="text-sm text-ink-2 tabular-nums">{formatSize(f.size)} · อัปโหลด {formatDateTime(f.createdAt)}</span>
              </span>
              <a href={`/api/challenge-files/${f.id}/download`} className={iconAction} aria-label={`ดาวน์โหลด ${f.fileName}`} title="ดาวน์โหลด">
                <DownloadSimple size={20} aria-hidden />
              </a>
              <button type="button" className={iconAction} aria-label={`ลบ ${f.fileName}`} title="ลบ" onClick={() => setTarget(f)}>
                <Trash size={20} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={upload} className="m-4 flex flex-col items-center gap-3 rounded-xl border border-dashed border-line-strong px-4 py-6 text-center sm:m-5">
        <UploadSimple size={28} aria-hidden className="text-ink-2" />
        <Input name="files" type="file" multiple aria-label="เลือกไฟล์โจทย์" className={`max-w-md ${fileInput}`} />
        <Button type="submit" variant="secondary" size="sm" loading={busy}>อัปโหลดไฟล์</Button>
      </form>
      <Dialog
        open={!!target}
        onClose={() => setTarget(null)}
        role="alertdialog"
        title="ลบไฟล์"
        description={`ลบ "${target?.fileName ?? ""}" ใช่ไหม ผู้เล่นจะดาวน์โหลดไฟล์นี้ไม่ได้อีก`}
        actions={
          <>
            <Button variant="ghost" onClick={() => setTarget(null)}>ยกเลิก</Button>
            <Button variant="danger" loading={busy} onClick={remove}>ลบไฟล์</Button>
          </>
        }
      />
    </>
  );
}
