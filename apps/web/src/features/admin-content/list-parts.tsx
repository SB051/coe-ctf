import { MagnifyingGlass, PencilSimple } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { Badge, Button, iconAction, Input, Pagination, Select } from "@/components/ui";
import { formatNumber } from "@/lib/format";
import { pageCount } from "./list-query";

type Option = { value: string; label: string };

/** Native file input inside the 44px Input: raised "choose file" chip. */
export const fileInput = "py-1.5 file:mr-3 file:h-8 file:cursor-pointer file:rounded-lg file:border-0 file:bg-raised file:px-3 file:font-semibold file:text-ink";

/** Row edit link: pencil icon, name in the accessible label. */
export function EditLink({ href, name }: { href: string; name: string }) {
  return (
    <Link href={href} className={iconAction} aria-label={`แก้ไข ${name}`} title="แก้ไข">
      <PencilSimple size={20} aria-hidden />
    </Link>
  );
}

/** Row actions cell content: icons right-aligned with a 2px gap. */
export const RowActions = ({ children }: { children: React.ReactNode }) => <div className="flex items-center justify-end gap-0.5">{children}</div>;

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
    <form method="get" action={action} role="search" className="flex flex-wrap gap-3">
      <div className="min-w-0 flex-[1_1_16rem]">
        <Input type="search" name={search.name} defaultValue={search.value} placeholder={search.placeholder} aria-label={search.placeholder} icon={<MagnifyingGlass />} />
      </div>
      {extra && (
        <div className="min-w-0 flex-[0_1_13rem]">
          <Select name={extra.name} defaultValue={extra.value} aria-label={extra.label}>
            {extra.options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </Select>
        </div>
      )}
      {status !== undefined && (
        <div className="min-w-0 flex-[0_1_12.5rem]">
          <Select name="status" defaultValue={status} aria-label="สถานะ">
            <option value="">ทุกสถานะ</option>
            <option value="active">ใช้งาน</option>
            <option value="deleted">ลบแล้ว</option>
          </Select>
        </div>
      )}
      <Button type="submit" variant="secondary">ค้นหา</Button>
    </form>
  );
}

export const StatusBadge = ({ status }: { status: string }) =>
  status === "active" ? <Badge tone="accent">ใช้งาน</Badge> : <Badge>ลบแล้ว</Badge>;

/** Total count + pagination under a list (outside the table panel). */
export function ListFooter({ total, page, pageSize, hrefFor }: { total: number; page: number; pageSize: number; hrefFor: (p: number) => string }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-label text-ink-2">ทั้งหมด <span className="tabular-nums">{formatNumber(total)}</span> รายการ</p>
      <Pagination page={page} pageCount={pageCount(total, pageSize)} hrefFor={hrefFor} />
    </div>
  );
}

/** Vertical rhythm for a list page: filter, table panel, footer (20px apart like the design). */
export const ListStack = ({ children }: { children: React.ReactNode }) => <div className="flex flex-col gap-5">{children}</div>;
