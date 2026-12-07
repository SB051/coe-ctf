import { MagnifyingGlass } from "@phosphor-icons/react/dist/ssr";
import { Button, Input, Select } from "@/components/ui";

type Field = { name: string; label: string; defaultValue?: string; options?: Array<[value: string, label: string]> };

/**
 * GET filter toolbar (state stays in the URL, works without JS). Labels are visually hidden:
 * the search box shows its label as placeholder, a select shows "ทุก<label>" when empty.
 */
export function FilterForm({ fields, submitLabel = "ค้นหา", className = "flex flex-wrap gap-3" }: { fields: Field[]; submitLabel?: string; className?: string }) {
  return (
    <form method="get" role="search" className={className}>
      {fields.map((f) => (
        <label key={f.name} className={f.options ? "min-w-0 flex-[1_1_11rem] sm:max-w-60" : "min-w-0 flex-[1_1_16rem]"}>
          <span className="sr-only">{f.label}</span>
          {f.options ? (
            <Select name={f.name} defaultValue={f.defaultValue ?? ""}>
              <option value="">ทุก{f.label}</option>
              {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          ) : (
            <Input type="search" name={f.name} defaultValue={f.defaultValue} placeholder={f.label} icon={<MagnifyingGlass />} />
          )}
        </label>
      ))}
      <Button type="submit" variant="secondary">{submitLabel}</Button>
    </form>
  );
}
