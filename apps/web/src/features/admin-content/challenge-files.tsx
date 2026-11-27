"use client";
import { DownloadSimple } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, Dialog, EmptyState, Input, Table, TBody, Td, Th, THead, Tr, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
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
        <EmptyState title="ยังไม่มีไฟล์แนบ" description="อัปโหลดไฟล์ที่ผู้เล่นต้องใช้ทำโจทย์ เช่น zip หรือ pcap" />
      ) : (
        <Table caption="ไฟล์ของโจทย์">
          <THead>
            <tr>
              <Th>ชื่อไฟล์</Th>
              <Th numeric>ขนาด</Th>
              <Th>อัปโหลดเมื่อ</Th>
              <Th className="text-right">จัดการ</Th>
            </tr>
          </THead>
          <TBody>
            {files.map((f) => (
              <Tr key={f.id}>
                <Td className="font-mono text-xs break-all">{f.fileName}</Td>
                <Td numeric className="whitespace-nowrap">{formatSize(f.size)}</Td>
                <Td className="whitespace-nowrap text-ink-2">{formatDateTime(f.createdAt)}</Td>
                <Td className="text-right whitespace-nowrap">
                  <a href={`/api/challenge-files/${f.id}/download`} className="inline-grid size-9 place-items-center rounded-control text-ink hover:bg-raised" aria-label={`ดาวน์โหลด ${f.fileName}`}>
                    <DownloadSimple size={18} />
                  </a>
                  <Button size="sm" variant="ghost" className="text-danger" onClick={() => setTarget(f)}>ลบ</Button>
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
      <form onSubmit={upload} className="flex flex-col gap-2 border-t border-line p-4 sm:flex-row sm:items-center sm:px-5">
        <Input name="files" type="file" multiple aria-label="เลือกไฟล์โจทย์" className="py-1.5 file:mr-3 file:rounded-control file:border-0 file:bg-raised file:px-3 file:py-1 sm:flex-1" />
        <Button type="submit" variant="secondary" loading={busy}>อัปโหลดไฟล์</Button>
      </form>
      <Dialog
        open={!!target}
        onClose={() => setTarget(null)}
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
