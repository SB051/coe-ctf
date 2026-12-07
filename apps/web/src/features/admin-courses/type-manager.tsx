"use client";
import { Plus } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge, Button, Dialog, EmptyState, FormField, Input, Panel, Table, TBody, Td, Th, THead, Tr, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { errorMessage } from "./logic";

type CourseType = { id: string; name: string; status: "active" | "deleted"; _count: { courses: number } };

export function TypeManager({ types }: { types: CourseType[] }) {
  const router = useRouter();
  const toast = useToast();
  // null = closed, "new" = create, otherwise the type being renamed
  const [editing, setEditing] = useState<CourseType | "new" | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const name = String(new FormData(e.currentTarget).get("name") ?? "").trim();
    if (!name) return setError("กรอกชื่อประเภทคอร์ส");
    setBusy(true);
    const { error: err } =
      editing === "new" ? await api.admin.courses.types.post({ name }) : await api.admin.courses.types({ typeId: editing!.id }).put({ name });
    setBusy(false);
    if (err) return setError(errorMessage(err));
    toast(editing === "new" ? "เพิ่มประเภทคอร์สแล้ว" : "บันทึกประเภทคอร์สแล้ว");
    setEditing(null);
    router.refresh();
  }

  async function toggle(t: CourseType) {
    const { error: err } = await api.admin.courses.types({ typeId: t.id }).toggle.post();
    if (err) return toast(errorMessage(err), "fault");
    toast(t.status === "active" ? "ปิดใช้งานประเภทคอร์สแล้ว" : "เปิดใช้งานประเภทคอร์สแล้ว");
    router.refresh();
  }

  const open = (v: CourseType | "new") => {
    setError(undefined);
    setEditing(v);
  };

  return (
    <>
      <div className="flex flex-col gap-5">
        <div>
          <Button onClick={() => open("new")}><Plus aria-hidden size={18} />เพิ่มประเภทคอร์ส</Button>
        </div>
        <Panel flush>
          {types.length === 0 ? (
            <EmptyState title="ยังไม่มีประเภทคอร์ส" description="เพิ่มประเภทแรกก่อนสร้างคอร์ส เช่น Web Security" />
          ) : (
            <Table caption="ประเภทคอร์ส">
              <THead>
                <tr>
                  <Th>ชื่อประเภท</Th>
                  <Th numeric>จำนวนคอร์ส</Th>
                  <Th>สถานะ</Th>
                  <Th><span className="sr-only">จัดการ</span></Th>
                </tr>
              </THead>
              <TBody>
                {types.map((t) => (
                  <Tr key={t.id}>
                    <Td className="font-semibold break-words">{t.name}</Td>
                    <Td numeric>{t._count.courses}</Td>
                    <Td>{t.status === "active" ? <Badge tone="accent">ใช้งาน</Badge> : <Badge>ปิดใช้งาน</Badge>}</Td>
                    <Td>
                      <div className="flex justify-end gap-1 whitespace-nowrap">
                        <Button size="sm" variant="ghost" onClick={() => open(t)} aria-label={`แก้ไข ${t.name}`}>แก้ไข</Button>
                        <Button size="sm" variant="ghost" onClick={() => toggle(t)} aria-label={`${t.status === "active" ? "ปิดใช้งาน" : "เปิดใช้งาน"} ${t.name}`}>
                          {t.status === "active" ? "ปิดใช้งาน" : "เปิดใช้งาน"}
                        </Button>
                      </div>
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
        </Panel>
      </div>
      <Dialog open={editing !== null} onClose={() => setEditing(null)} title={editing === "new" ? "เพิ่มประเภทคอร์ส" : "แก้ไขประเภทคอร์ส"}>
        {editing !== null && (
          <form noValidate onSubmit={save} className="flex flex-col gap-4">
            <FormField label="ชื่อประเภทคอร์ส" error={error} required>
              <Input name="name" defaultValue={editing === "new" ? "" : editing.name} maxLength={255} autoFocus />
            </FormField>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setEditing(null)}>ยกเลิก</Button>
              <Button type="submit" loading={busy}>บันทึก</Button>
            </div>
          </form>
        )}
      </Dialog>
    </>
  );
}
