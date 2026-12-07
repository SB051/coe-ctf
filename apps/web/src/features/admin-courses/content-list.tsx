"use client";
import { ArrowDown, ArrowUp, DotsSixVertical, PencilSimple, Trash } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, ButtonLink, Dialog, EmptyState, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { errorMessage, moveItem } from "./logic";

type Item = {
  id: string; type: "header" | "section" | "question"; position: number; exp: number; header: string; headerDescription: string;
  challenge: { id: string; name: string } | null;
};

const iconBase = "grid size-10 place-items-center rounded-control text-ink-2 transition-colors duration-120 hover:bg-raised disabled:opacity-30 disabled:pointer-events-none";
const iconBtn = `${iconBase} hover:text-ink`;

export function ContentList({ courseId, items: initial }: { courseId: string; items: Item[] }) {
  const router = useRouter();
  const toast = useToast();
  const [items, setItems] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [toDelete, setToDelete] = useState<Item | null>(null);
  const [synced, setSynced] = useState(initial);
  // Server data changed (router.refresh after save/delete): take it as the new truth.
  if (synced !== initial) {
    setSynced(initial);
    setItems(initial);
  }

  async function reorder(from: number, to: number) {
    const next = moveItem(items, from, to);
    if (next === items) return;
    const before = items;
    setItems(next);
    setSaving(true);
    const { error } = await api.admin.courses({ id: courseId }).contents.order.put({ ids: next.map((i) => i.id) });
    setSaving(false);
    if (error) {
      setItems(before);
      toast(errorMessage(error, "จัดลำดับไม่สำเร็จ ลองใหม่อีกครั้ง"), "fault");
    } else toast("จัดลำดับแล้ว");
    router.refresh();
  }

  async function remove(item: Item) {
    setToDelete(null);
    const { error } = await api.admin.courses({ id: courseId }).contents({ contentId: item.id }).delete();
    if (error) return toast(errorMessage(error, "ลบไม่สำเร็จ ลองใหม่อีกครั้ง"), "fault");
    toast(item.type === "question" ? "ลบคำถามแล้ว" : "ลบบทเรียนแล้ว");
    router.refresh();
  }

  if (!items.length)
    return (
      <EmptyState
        title="ยังไม่มีเนื้อหาในคอร์สนี้"
        description="เริ่มจากเพิ่มบทเรียนแรก แล้วเพิ่มคำถามเพื่อให้ผู้เรียนได้ฝึก"
        action={<ButtonLink href={`/admin/courses/${courseId}/contents/new?type=section`} size="sm">เพิ่มบทเรียน</ButtonLink>}
      />
    );

  return (
    <>
      <ol className="divide-y divide-line" aria-busy={saving}>
        {items.map((item, i) => (
          <li
            key={item.id}
            draggable={!saving}
            onDragStart={(e) => {
              setDragFrom(i);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              if (dragFrom === null) return;
              e.preventDefault();
              setDragOver(i);
            }}
            onDragEnd={() => {
              setDragFrom(null);
              setDragOver(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragFrom !== null) void reorder(dragFrom, i);
              setDragFrom(null);
              setDragOver(null);
            }}
            className={cn(
              "flex items-start gap-2 px-2 py-3 transition-colors duration-120 sm:gap-3 sm:px-4",
              dragFrom === i && "opacity-50",
              dragOver === i && dragFrom !== i && "bg-raised",
            )}
          >
            <span aria-hidden className="hidden h-10 cursor-grab items-center text-ink-2 sm:flex" title="ลากเพื่อจัดลำดับ">
              <DotsSixVertical size={20} />
            </span>
            <span className="w-7 shrink-0 pt-2 text-right font-display text-lg font-bold tabular-nums">{i + 1}</span>
            <div className="min-w-0 flex-1 pt-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge tone={item.type === "question" ? "outline" : "neutral"}>{item.type === "question" ? "คำถาม" : "บทเรียน"}</Badge>
                <Badge>{item.exp} EXP</Badge>
              </div>
              <p className="mt-1 font-semibold break-words">{item.header}</p>
              {item.headerDescription && <p className="text-sm break-words text-ink-2">{item.headerDescription}</p>}
              {item.challenge && <p className="mt-0.5 text-sm text-ink-2">โจทย์: {item.challenge.name}</p>}
            </div>
            <div className="grid shrink-0 grid-cols-2 sm:flex">
              <button type="button" className={iconBtn} aria-label={`เลื่อน "${item.header}" ขึ้น`} disabled={i === 0 || saving} onClick={() => reorder(i, i - 1)}>
                <ArrowUp size={18} />
              </button>
              <button type="button" className={iconBtn} aria-label={`เลื่อน "${item.header}" ลง`} disabled={i === items.length - 1 || saving} onClick={() => reorder(i, i + 1)}>
                <ArrowDown size={18} />
              </button>
              <Link href={`/admin/courses/${courseId}/contents/${item.id}/edit`} className={iconBtn} aria-label={`แก้ไข "${item.header}"`}>
                <PencilSimple size={18} />
              </Link>
              <button type="button" className={cn(iconBase, "hover:text-danger")} aria-label={`ลบ "${item.header}"`} onClick={() => setToDelete(item)}>
                <Trash size={18} />
              </button>
            </div>
          </li>
        ))}
      </ol>
      <Dialog
        open={!!toDelete}
        role="alertdialog"
        onClose={() => setToDelete(null)}
        title={toDelete?.type === "question" ? `ลบคำถาม “${toDelete?.header}”?` : `ลบบทเรียน “${toDelete?.header}”?`}
        description="เนื้อหาที่เหลือจะเลื่อนลำดับขึ้นมาแทน ความคืบหน้าที่ผู้เรียนทำไว้แล้วยังอยู่"
        actions={
          <>
            <Button variant="secondary" onClick={() => setToDelete(null)}>ยกเลิก</Button>
            <Button variant="danger" onClick={() => toDelete && remove(toDelete)}>
              {toDelete?.type === "question" ? "ลบคำถาม" : "ลบบทเรียน"}
            </Button>
          </>
        }
      />
    </>
  );
}
