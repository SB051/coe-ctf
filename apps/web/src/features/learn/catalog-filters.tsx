import { MagnifyingGlass } from "@phosphor-icons/react/ssr";
import Link from "next/link";
import { Button, ButtonLink, pillClass } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";

type Props = { name?: string; type?: string; enrollment: string; types: { id: string; name: string }[]; filtered: boolean };

const enrollmentTabs = [
  ["all", "ทั้งหมด"],
  ["enrolled", "ลงทะเบียนแล้ว"],
  ["not_enrolled", "ยังไม่ได้ลงทะเบียน"],
] as const;

/** Enrollment pills (links, so the filter stays a plain GET) plus a search / type form. */
export function CatalogFilters({ name, type, enrollment, types, filtered }: Props) {
  const href = (e: string) => {
    const q = new URLSearchParams();
    if (name) q.set("name", name);
    if (type) q.set("type", type);
    if (e !== "all") q.set("enrollment", e);
    const s = q.toString();
    return s ? `/courses?${s}` : "/courses";
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <nav aria-label="กรองตามการลงทะเบียน" className="flex flex-wrap gap-1.5">
        {enrollmentTabs.map(([value, label]) => {
          const current = value === enrollment;
          return (
            <Link
              key={value}
              href={href(value)}
              aria-current={current ? "page" : undefined}
              className={pillClass(current)}
            >
              {label}
            </Link>
          );
        })}
      </nav>
      <form method="get" role="search" className="flex flex-wrap items-center gap-2 max-sm:w-full">
        <input type="hidden" name="enrollment" value={enrollment} />
        <div className="min-w-0 flex-[1_1_16rem] sm:w-80 sm:flex-none">
          <Input name="name" type="search" defaultValue={name} placeholder="ค้นหาคอร์ส" aria-label="ค้นหาคอร์ส" maxLength={100} icon={<MagnifyingGlass />} />
        </div>
        {types.length > 0 && (
          <div className="min-w-0 flex-[1_1_10rem] sm:w-44 sm:flex-none">
            <Select name="type" defaultValue={type ?? ""} aria-label="ประเภทคอร์ส">
              <option value="">ทุกประเภท</option>
              {types.map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </Select>
          </div>
        )}
        <Button type="submit" variant="secondary">ค้นหา</Button>
        {filtered && <ButtonLink href="/courses" variant="ghost">ล้างตัวกรอง</ButtonLink>}
      </form>
    </div>
  );
}
