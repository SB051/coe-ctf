import { Badge, Button, Input, Pagination, Select } from "@/components/ui";
import { formatNumber } from "@/lib/format";
import { pageCount } from "./list-query";

type Option = { value: string; label: string };

/** GET search form: filters live in the URL, so lists are linkable and paginate with their filters. */
export function FilterBar({
  action, search, status, extra,
}: {
  action: string;
  search: { name: string; value: string; placeholder: string };
  status?: string;
  extra?: { name: string; value: string; label: string; options: Option[] };
}) {
  return (
    <form method="get" action={action} role="search" className="flex flex-col gap-2 border-b border-line p-4 sm:flex-row sm:flex-wrap sm:items-center sm:px-5">
      <Input name={search.name} defaultValue={search.value} placeholder={search.placeholder} aria-label={search.placeholder} className="sm:w-72" />
      {extra && (
        <Select name={extra.name} defaultValue={extra.value} aria-label={extra.label} className="sm:w-52">
          {extra.options.map((o) => (
            <option key={o.value} value={o.value}>{o.label}</option>
          ))}
        </Select>
      )}
      {status !== undefined && (
        <Select name="status" defaultValue={status} aria-label="สถานะ" className="sm:w-40">
          <option value="">ทุกสถานะ</option>
          <option value="active">ใช้งาน</option>
          <option value="deleted">ลบแล้ว</option>
        </Select>
      )}
      <Button type="submit" variant="secondary">ค้นหา</Button>
    </form>
  );
}

export const StatusBadge = ({ status }: { status: string }) =>
  status === "active" ? <Badge tone="accent">ใช้งาน</Badge> : <Badge>ลบแล้ว</Badge>;

/** Total count + pagination under a list. */
export function ListFooter({ total, page, pageSize, hrefFor }: { total: number; page: number; pageSize: number; hrefFor: (p: number) => string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5">
      <p className="text-sm text-ink-2">ทั้งหมด {formatNumber(total)} รายการ</p>
      <Pagination page={page} pageCount={pageCount(total, pageSize)} hrefFor={hrefFor} />
    </div>
  );
}
