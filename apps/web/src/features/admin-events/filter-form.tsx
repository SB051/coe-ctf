"use client";
import { Button, FormField, Input, Select } from "@/components/ui";

type Field = { name: string; label: string; defaultValue?: string; options?: Array<[value: string, label: string]> };

/**
 * GET filter form (state stays in the URL, works without JS). Client component because FormField
 * clones its child, which fails when a server page passes client controls across the boundary.
 */
export function FilterForm({ fields, submitLabel = "ค้นหา", className }: { fields: Field[]; submitLabel?: string; className: string }) {
  return (
    <form method="get" className={className}>
      {fields.map((f) => (
        <FormField key={f.name} label={f.label}>
          {f.options ? (
            <Select name={f.name} defaultValue={f.defaultValue ?? ""}>
              <option value="">ทั้งหมด</option>
              {f.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </Select>
          ) : (
            <Input type="search" name={f.name} defaultValue={f.defaultValue} />
          )}
        </FormField>
      ))}
      <Button type="submit" variant="secondary">{submitLabel}</Button>
    </form>
  );
}
