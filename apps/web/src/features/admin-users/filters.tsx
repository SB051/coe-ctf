import { MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import { Button, ButtonLink, Input, Select } from "@/components/ui";
import { roleLabel, roles, statusLabel, statuses, type toQuery } from "./logic";

/** Toolbar above the table: search grows, selects keep a fixed width, labels are for screen readers. */
export function UserFilters({ query, organizations }: { query: ReturnType<typeof toQuery>; organizations: Array<{ id: string; name: string }> }) {
  const filtered = Boolean(query.search || query.status || query.role || query.organizationId);
  return (
    <form method="get" role="search" aria-label="กรองรายชื่อผู้ใช้" className="flex flex-wrap items-center gap-3">
      <label className="min-w-0 flex-[1_1_16rem]">
        <span className="sr-only">ค้นหา</span>
        <Input name="search" type="search" defaultValue={query.search} placeholder="ค้นหาชื่อ ชื่อผู้ใช้ อีเมล หรือเบอร์โทร" icon={<MagnifyingGlass />} />
      </label>
      <label className="min-w-0 flex-[1_1_10rem] sm:max-w-50">
        <span className="sr-only">สถานะ</span>
        <Select name="status" defaultValue={query.status ?? ""}>
          <option value="">ทุกสถานะ</option>
          {statuses.map((s) => <option key={s} value={s}>{statusLabel[s]}</option>)}
        </Select>
      </label>
      <label className="min-w-0 flex-[1_1_10rem] sm:max-w-50">
        <span className="sr-only">บทบาท</span>
        <Select name="role" defaultValue={query.role ?? ""}>
          <option value="">ทุกบทบาท</option>
          {roles.map((r) => <option key={r} value={r}>{roleLabel[r]}</option>)}
        </Select>
      </label>
      <label className="min-w-0 flex-[1_1_10rem] sm:max-w-50">
        <span className="sr-only">หน่วยงาน</span>
        <Select name="organizationId" defaultValue={query.organizationId ?? ""}>
          <option value="">ทุกหน่วยงาน</option>
          {organizations.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
      </label>
      <div className="flex gap-2">
        <Button type="submit" variant="secondary">ค้นหา</Button>
        {filtered && <ButtonLink href="/admin/accounts" variant="ghost">ล้างตัวกรอง</ButtonLink>}
      </div>
    </form>
  );
}
