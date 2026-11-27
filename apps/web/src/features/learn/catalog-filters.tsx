"use client";
// Client component: FormField clones its child, which needs a real element (not an RSC reference).
import { Button, ButtonLink } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/field";

type Props = { name?: string; type?: string; enrollment: string; types: { id: string; name: string }[]; filtered: boolean };

export function CatalogFilters({ name, type, enrollment, types, filtered }: Props) {
  return (
    <form method="get" className="grid gap-3 rounded-panel border border-line bg-surface p-4 sm:grid-cols-[1fr_12rem_12rem_auto] sm:items-end sm:p-5">
      <FormField label="ค้นหา">
        <Input name="name" type="search" defaultValue={name} placeholder="ชื่อหรือรายละเอียดคอร์ส" maxLength={100} />
      </FormField>
      <FormField label="ประเภทคอร์ส">
        <Select name="type" defaultValue={type ?? ""}>
          <option value="">ทุกประเภท</option>
          {types.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </Select>
      </FormField>
      <FormField label="การลงทะเบียน">
        <Select name="enrollment" defaultValue={enrollment}>
          <option value="all">ทั้งหมด</option>
          <option value="enrolled">ลงทะเบียนแล้ว</option>
          <option value="not_enrolled">ยังไม่ได้ลงทะเบียน</option>
        </Select>
      </FormField>
      <div className="flex gap-2">
        <Button type="submit" variant="secondary">ค้นหา</Button>
        {filtered && <ButtonLink href="/courses" variant="ghost">ล้างตัวกรอง</ButtonLink>}
      </div>
    </form>
  );
}
