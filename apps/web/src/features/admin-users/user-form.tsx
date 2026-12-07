"use client";
import { WarningCircle } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, FormField, Input, Note, Select, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { apiError, fieldForCode, roleLabel, roles, validateUser, type Role, type UserValues } from "./logic";

type Org = { id: string; name: string };
type Errors = Partial<Record<keyof UserValues, string>> & { form?: string };

/** Create (no `userId`) or edit a user's profile and roles. Passwords are set only on create. */
export function UserForm({ userId, initial, organizations }: { userId?: string; initial?: Partial<UserValues>; organizations: Org[] }) {
  const router = useRouter();
  const toast = useToast();
  const create = !userId;
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const s = (k: string) => String(f.get(k) ?? "");
    const v: UserValues = {
      username: s("username").trim(), name: s("name"), firstName: s("firstName"), lastName: s("lastName"), email: s("email").trim(),
      phoneNumber: s("phoneNumber").trim(), organizationId: s("organizationId"), roles: f.getAll("roles") as Role[],
      password: s("password"), confirmPassword: s("confirmPassword"),
    };
    const next = validateUser(v, create);
    setErrors(next);
    if (Object.keys(next).length) return;

    setBusy(true);
    const body = { username: v.username, name: v.name, firstName: v.firstName, lastName: v.lastName, email: v.email, phoneNumber: v.phoneNumber, organizationId: v.organizationId, roles: v.roles };
    const res = create
      ? await api.admin.accounts.post({ ...body, password: v.password ?? "" })
      : await api.admin.accounts({ id: userId }).put(body);
    setBusy(false);
    if (res.error) {
      const { code, message } = apiError(res.error);
      return setErrors({ [fieldForCode[code] ?? "form"]: message });
    }
    toast(create ? "สร้างบัญชีแล้ว" : "บันทึกข้อมูลแล้ว");
    if (create) router.push(`/admin/accounts/${res.data!.id}`);
    else router.refresh();
  }

  return (
    <form noValidate onSubmit={onSubmit} className="grid max-w-3xl gap-4 sm:grid-cols-2">
      {errors.form && (
        <Note tone="fault" role="alert" className="sm:col-span-2">
          {errors.form}
        </Note>
      )}
      <FormField label="ชื่อผู้ใช้" hint="ใช้เข้าสู่ระบบ: a-z, 0-9, _ หรือ ." error={errors.username} required>
        <Input name="username" defaultValue={initial?.username} autoComplete="off" className="font-mono" />
      </FormField>
      <FormField label="ชื่อที่แสดง" hint="ชื่อที่ผู้เล่นคนอื่นเห็นในตารางคะแนน" error={errors.name} required>
        <Input name="name" defaultValue={initial?.name} maxLength={255} />
      </FormField>
      <FormField label="ชื่อ" error={errors.firstName} required>
        <Input name="firstName" defaultValue={initial?.firstName} maxLength={128} />
      </FormField>
      <FormField label="นามสกุล" error={errors.lastName} required>
        <Input name="lastName" defaultValue={initial?.lastName} maxLength={128} />
      </FormField>
      <FormField label="อีเมล" error={errors.email} required>
        <Input name="email" type="email" defaultValue={initial?.email} autoComplete="off" />
      </FormField>
      <FormField label="หมายเลขโทรศัพท์" hint="ไม่บังคับ ตัวเลข 10 หลัก" error={errors.phoneNumber}>
        <Input name="phoneNumber" inputMode="numeric" defaultValue={initial?.phoneNumber} maxLength={10} />
      </FormField>
      <FormField label="หน่วยงาน" error={errors.organizationId}>
        <Select name="organizationId" defaultValue={initial?.organizationId ?? ""}>
          <option value="">ไม่เลือก</option>
          {organizations.map((o) => (
            <option key={o.id} value={o.id}>{o.name}</option>
          ))}
        </Select>
      </FormField>
      <fieldset className="flex flex-col gap-1.5" aria-describedby={errors.roles ? "roles-error" : undefined}>
        <legend className="mb-1.5 text-label font-semibold text-ink">
          บทบาท<span className="text-danger"> *</span>
        </legend>
        <div className="flex flex-wrap gap-x-5">
          {roles.map((r) => (
            <label key={r} className="flex min-h-11 cursor-pointer items-center gap-2.5">
              <input type="checkbox" name="roles" value={r} defaultChecked={(initial?.roles ?? ["user"]).includes(r)} className="size-5 accent-accent-fill" />
              {roleLabel[r]}
            </label>
          ))}
        </div>
        {errors.roles && (
          <p id="roles-error" role="alert" className="flex items-start gap-1.5 text-sm text-danger">
            <WarningCircle aria-hidden size={16} className="mt-[0.2em] shrink-0" />
            {errors.roles}
          </p>
        )}
      </fieldset>
      {create && (
        <>
          <FormField label="รหัสผ่าน" hint="อย่างน้อย 8 ตัวอักษร" error={errors.password} required>
            <Input name="password" type="password" autoComplete="new-password" />
          </FormField>
          <FormField label="ยืนยันรหัสผ่าน" error={errors.confirmPassword} required>
            <Input name="confirmPassword" type="password" autoComplete="new-password" />
          </FormField>
        </>
      )}
      <div className="flex justify-end gap-2 border-t border-line pt-5 sm:col-span-2">
        <Button type="submit" loading={busy}>{create ? "สร้างบัญชี" : "บันทึกข้อมูล"}</Button>
      </div>
    </form>
  );
}
