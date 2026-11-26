"use client";
// Client component because ui/FormField clones its child (Children.only fails on server-rendered children).
import { Button, ButtonLink, FormField, Input, Select } from "@/components/ui";
import { roleLabel, roles, statusLabel, statuses, type toQuery } from "./logic";

export function UserFilters({ query, organizations }: { query: ReturnType<typeof toQuery>; organizations: Array<{ id: string; name: string }> }) {
  const filtered = Boolean(query.search || query.status || query.role || query.organizationId);
  return (
    <form method="get" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto] lg:items-end">
      <FormField label="ค้นหา">
        <Input name="search" type="search" defaultValue={query.search} placeholder="ชื่อที่แสดง ชื่อผู้ใช้ อีเมล หรือเบอร์โทร" />
      </FormField>
      <FormField label="สถานะ">
        <Select name="status" defaultValue={query.status ?? ""}>
          <option value="">ทุกสถานะ</option>
          {statuses.map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
        </Select>
      </FormField>
      <FormField label="บทบาท">
        <Select name="role" defaultValue={query.role ?? ""}>
          <option value="">ทุกบทบาท</option>
          {roles.map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}
        </Select>
      </FormField>
      <FormField label="หน่วยงาน">
        <Select name="organizationId" defaultValue={query.organizationId ?? ""}>
          <option value="">ทุกหน่วยงาน</option>
          {organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
      </FormField>
      <div className="flex gap-2">
        <Button type="submit" variant="secondary">ค้นหา</Button>
        {filtered && <ButtonLink href="/admin/accounts" variant="ghost">ล้างตัวกรอง</ButtonLink>}
      </div>
    </form>
  );
}
