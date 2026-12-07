"use client";
import { FloppyDisk } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, ButtonLink, FormField, Input, Note, Textarea, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { fileInput } from "./list-parts";
import { apiMessage } from "./list-query";

type Org = { id: string; name: string; description: string; province: string; logoUrl: string | null };
type Errors = Partial<Record<"name" | "image" | "form", string>>;
const MAX = 5 * 1024 * 1024;

export function OrganizationForm({ org }: { org?: Org }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Errors>({});

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const f = new FormData(formEl);
    const name = String(f.get("name") ?? "").trim();
    const image = f.get("image");
    const file = image instanceof File && image.size > 0 ? image : undefined;
    const next: Errors = {};
    if (name.length < 4 || name.length > 255) next.name = "ชื่อหน่วยงานต้องมี 4-255 ตัวอักษร";
    if (file && file.size > MAX) next.image = "รูปภาพต้องมีขนาดไม่เกิน 5 MB";
    setErrors(next);
    if (Object.keys(next).length) return;
    const body = {
      name, description: String(f.get("description") ?? ""), province: String(f.get("province") ?? ""),
      ...(file ? { image: file } : {}),
    };
    setBusy(true);
    const { data, error } = org ? await api.admin.organizations({ id: org.id }).put(body) : await api.admin.organizations.post(body);
    setBusy(false);
    if (error || !data) {
      const msg = apiMessage(error);
      const code = (error as { value?: { error?: { code?: string } } }).value?.error?.code ?? "";
      return setErrors(code.startsWith("UNSUPPORTED") || code === "FILE_TOO_LARGE" ? { image: msg } : { form: msg });
    }
    toast(org ? "บันทึกหน่วยงานแล้ว" : "สร้างหน่วยงานแล้ว");
    if (org) {
      (formEl.elements.namedItem("image") as HTMLInputElement).value = "";
      router.refresh();
    } else router.push("/admin/organizations");
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
      {errors.form && <Note tone="fault" role="alert">{errors.form}</Note>}
      <FormField label="ชื่อหน่วยงาน" hint="4-255 ตัวอักษร" error={errors.name} required>
        <Input name="name" defaultValue={org?.name} maxLength={255} />
      </FormField>
      <FormField label="จังหวัด">
        <Input name="province" defaultValue={org?.province} maxLength={255} />
      </FormField>
      <FormField label="รายละเอียด">
        <Textarea name="description" defaultValue={org?.description} rows={4} />
      </FormField>
      <div className="flex items-start gap-4">
        {org?.logoUrl && (
          // eslint-disable-next-line @next/next/no-img-element -- signed MinIO URL behind a redirect, not optimisable
          <img src={org.logoUrl} alt={`โลโก้ ${org.name}`} className="size-20 shrink-0 rounded-xl border border-line bg-paper object-contain" />
        )}
        <FormField label={org?.logoUrl ? "เปลี่ยนโลโก้" : "โลโก้"} hint="PNG, JPEG, WebP หรือ GIF ไม่เกิน 5 MB" error={errors.image} className="min-w-0 flex-1">
          <Input name="image" type="file" accept="image/png,image/jpeg,image/webp,image/gif" className={fileInput} />
        </FormField>
      </div>
      <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
        <ButtonLink href="/admin/organizations" variant="ghost">ยกเลิก</ButtonLink>
        <Button type="submit" loading={busy}>
          <FloppyDisk size={18} aria-hidden />
          {org ? "บันทึกหน่วยงาน" : "สร้างหน่วยงาน"}
        </Button>
      </div>
    </form>
  );
}
