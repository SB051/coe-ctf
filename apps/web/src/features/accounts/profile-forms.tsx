"use client";
import { WarningCircle } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/button";
import { FormField, Input, Select } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { FormError } from "./auth-forms";
import { Avatar } from "./avatar";
import type { OrganizationOption, Profile } from "./data";
import { AVATAR_TYPES, avatarFileError, readApiError } from "./messages";

type Fields = Record<string, string>;
const formValues = (form: HTMLFormElement) =>
  Object.fromEntries([...new FormData(form)].map(([k, v]) => [k, String(v)])) as Fields;

/** Shared submit plumbing: busy flag, top-level error, field errors, toast + redirect on success. */
function useSubmit(done: { toast: string; to: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<Fields>({});
  async function run(call: () => Promise<{ error: unknown }>) {
    setBusy(true);
    setError(null);
    setFields({});
    const { error: e } = await call();
    if (e) {
      const r = readApiError(e as { value?: unknown });
      setBusy(false);
      setFields(r.fields);
      if (!Object.keys(r.fields).length) setError(r.message);
      return;
    }
    toast(done.toast);
    router.push(done.to);
    router.refresh();
  }
  return { busy, error, fields, setFields, run };
}

const actionRow = "mt-2 flex flex-wrap justify-end gap-2";

function OrganizationSelect({ orgs, current, allowNone, error }: { orgs: OrganizationOption[]; current: Profile["organization"]; allowNone: boolean; error?: string }) {
  // A deactivated current org stays selectable for this user only, so saving other fields keeps it.
  const options = current && !orgs.some((o) => o.id === current.id) ? [{ id: current.id, name: `${current.name} (ปิดใช้งานแล้ว)` }, ...orgs] : orgs;
  return (
    <FormField label="สังกัด" hint="โรงเรียน มหาวิทยาลัย หรือหน่วยงานของคุณ" error={error} required={!allowNone}>
      <Select name="organizationId" defaultValue={current?.id ?? ""}>
        {(allowNone || !current) && <option value="">{allowNone ? "ไม่เลือก" : "เลือกสังกัด"}</option>}
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.name}
          </option>
        ))}
      </Select>
    </FormField>
  );
}

export function AvatarUpload({ profile }: { profile: Profile }) {
  const router = useRouter();
  const toast = useToast();
  const input = useRef<HTMLInputElement>(null);
  const [url, setUrl] = useState(profile.avatarUrl);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow picking the same file again
    if (!file) return;
    const bad = avatarFileError(file);
    if (bad) return setError(bad);
    setBusy(true);
    setError(null);
    const { data, error: err } = await api.profile.avatar.post({ file });
    setBusy(false);
    if (err || !data) return setError(readApiError(err, "อัปโหลดรูปไม่สำเร็จ ลองใหม่อีกครั้ง").message);
    setUrl(data.avatarUrl);
    toast("อัปโหลดรูปแล้ว");
    router.refresh();
  }

  return (
    <div className="flex flex-wrap items-center gap-5">
      <Avatar url={url} name={profile.name || profile.username || "?"} size={80} />
      <div className="flex min-w-0 flex-col gap-2">
        <input ref={input} type="file" accept={AVATAR_TYPES.join(",")} className="sr-only" tabIndex={-1} aria-hidden onChange={onPick} />
        <Button variant="secondary" size="sm" loading={busy} onClick={() => input.current?.click()} className="self-start">
          {url ? "เปลี่ยนรูปโปรไฟล์" : "อัปโหลดรูปโปรไฟล์"}
        </Button>
        <p className="text-sm text-ink-2">PNG, JPEG หรือ WebP ไม่เกิน 2 MB แนะนำรูปสี่เหลี่ยมจัตุรัส</p>
        {error && (
          <p role="alert" className="flex items-center gap-1.5 text-sm text-danger">
            <WarningCircle size={16} aria-hidden className="shrink-0" />
            {error}
          </p>
        )}
      </div>
    </div>
  );
}

export function ProfileForm({ profile, orgs }: { profile: Profile; orgs: OrganizationOption[] }) {
  const s = useSubmit({ toast: "บันทึกโปรไฟล์แล้ว", to: "/profile" });
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = formValues(e.currentTarget);
    void s.run(() =>
      api.profile.put({
        name: v.name ?? "",
        firstName: v.firstName ?? "",
        lastName: v.lastName ?? "",
        phoneNumber: v.phoneNumber ?? "",
        organizationId: v.organizationId || null,
      }),
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <FormError message={s.error} />
      <FormField label="ชื่อที่แสดง" hint="แสดงบนตารางคะแนน ห้ามซ้ำกับคนอื่น" error={s.fields.name} required>
        <Input name="name" defaultValue={profile.name} maxLength={255} autoComplete="nickname" />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="ชื่อ" error={s.fields.firstName} required>
          <Input name="firstName" defaultValue={profile.firstName} maxLength={128} autoComplete="given-name" />
        </FormField>
        <FormField label="นามสกุล" error={s.fields.lastName} required>
          <Input name="lastName" defaultValue={profile.lastName} maxLength={128} autoComplete="family-name" />
        </FormField>
      </div>
      <FormField label="หมายเลขโทรศัพท์" hint="ตัวเลข 10 หลัก ไม่บังคับ" error={s.fields.phoneNumber}>
        <Input name="phoneNumber" defaultValue={profile.phoneNumber} inputMode="numeric" maxLength={10} autoComplete="tel-national" />
      </FormField>
      <OrganizationSelect orgs={orgs} current={profile.organization} allowNone error={s.fields.organizationId} />
      <div className={actionRow}>
        <ButtonLink href="/profile" variant="ghost">
          ยกเลิก
        </ButtonLink>
        <Button type="submit" loading={s.busy}>
          บันทึก
        </Button>
      </div>
    </form>
  );
}

export function SetupForm({ profile, orgs }: { profile: Profile; orgs: OrganizationOption[] }) {
  const s = useSubmit({ toast: "ตั้งค่าบัญชีแล้ว", to: "/home" });
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = formValues(e.currentTarget);
    void s.run(() => api.profile.setup.put({ name: v.name ?? "", organizationId: v.organizationId || null }));
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <FormError message={s.error} />
      <FormField label="ชื่อที่แสดง" hint="ชื่อแฮกเกอร์ของคุณ แสดงบนตารางคะแนน ห้ามซ้ำกับคนอื่น" error={s.fields.name} required>
        <Input name="name" defaultValue={profile.name} maxLength={255} autoComplete="nickname" autoFocus />
      </FormField>
      <OrganizationSelect orgs={orgs} current={profile.organization} allowNone error={s.fields.organizationId} />
      <div className="mt-2 flex justify-end border-t border-line pt-4">
        <Button type="submit" loading={s.busy}>
          เริ่มใช้งาน
        </Button>
      </div>
    </form>
  );
}

export function OrganizationForm({ profile, orgs }: { profile: Profile; orgs: OrganizationOption[] }) {
  const s = useSubmit({ toast: "เปลี่ยนสังกัดแล้ว", to: "/profile" });
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const id = formValues(e.currentTarget).organizationId;
    if (!id) return s.setFields({ organizationId: "เลือกสังกัดจากรายการ" });
    void s.run(() => api.profile.organization.put({ organizationId: id }));
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <FormError message={s.error} />
      <OrganizationSelect orgs={orgs} current={profile.organization} allowNone={false} error={s.fields.organizationId} />
      <div className={actionRow}>
        <ButtonLink href="/profile" variant="ghost">
          ยกเลิก
        </ButtonLink>
        <Button type="submit" loading={s.busy}>
          บันทึก
        </Button>
      </div>
    </form>
  );
}

export function PasswordForm({ hasPassword, forced = false }: { hasPassword: boolean; forced?: boolean }) {
  const s = useSubmit({ toast: hasPassword ? "เปลี่ยนรหัสผ่านแล้ว" : "ตั้งรหัสผ่านแล้ว", to: "/profile" });
  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = formValues(e.currentTarget);
    const local: Fields = {};
    if (hasPassword && !v.currentPassword) local.currentPassword = "กรอกรหัสผ่านปัจจุบัน";
    if ((v.newPassword ?? "").length < 8) local.newPassword = "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร";
    if (v.newPassword !== v.confirmPassword) local.confirmPassword = "รหัสผ่านใหม่และการยืนยันรหัสผ่านไม่ตรงกัน";
    if (Object.keys(local).length) return s.setFields(local);
    void s.run(() =>
      api.profile.password.put({
        currentPassword: hasPassword ? v.currentPassword : undefined,
        newPassword: v.newPassword ?? "",
        confirmPassword: v.confirmPassword ?? "",
      }),
    );
  }
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <FormError message={s.error} />
      {hasPassword && (
        <FormField label="รหัสผ่านปัจจุบัน" error={s.fields.currentPassword} required>
          <Input name="currentPassword" type="password" autoComplete="current-password" maxLength={128} />
        </FormField>
      )}
      <FormField label="รหัสผ่านใหม่" hint="อย่างน้อย 8 ตัวอักษร" error={s.fields.newPassword} required>
        <Input name="newPassword" type="password" autoComplete="new-password" maxLength={128} />
      </FormField>
      <FormField label="ยืนยันรหัสผ่านใหม่" error={s.fields.confirmPassword} required>
        <Input name="confirmPassword" type="password" autoComplete="new-password" maxLength={128} />
      </FormField>
      <div className={actionRow}>
        {!forced && (
          <ButtonLink href="/profile" variant="ghost">
            ยกเลิก
          </ButtonLink>
        )}
        <Button type="submit" loading={s.busy}>
          {hasPassword ? "เปลี่ยนรหัสผ่าน" : "ตั้งรหัสผ่าน"}
        </Button>
      </div>
    </form>
  );
}

/** Explicit Google linking for a signed-in user (sign-in with Google never links by itself). */
export function LinkGoogleButton() {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      size="sm"
      variant="secondary"
      loading={busy}
      onClick={() => {
        setBusy(true);
        void authClient.linkSocial({ provider: "google", callbackURL: "/profile", errorCallbackURL: "/profile" });
      }}
    >
      เชื่อมบัญชี Google
    </Button>
  );
}
