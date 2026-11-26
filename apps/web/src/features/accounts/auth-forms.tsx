"use client";
// Owned by the foundation for now; the accounts slice takes this folder over.
import { GoogleLogo } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/field";
import { authClient } from "@/lib/auth-client";
import { safeNext } from "@/lib/redirect";

const authErrors: Record<string, string> = {
  INVALID_USERNAME_OR_PASSWORD: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง",
  INVALID_EMAIL_OR_PASSWORD: "อีเมลหรือรหัสผ่านไม่ถูกต้อง",
  USERNAME_IS_ALREADY_TAKEN: "ชื่อผู้ใช้นี้มีคนใช้แล้ว เลือกชื่ออื่น",
  USER_ALREADY_EXISTS: "อีเมลนี้สมัครไว้แล้ว เข้าสู่ระบบแทน",
  USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL: "อีเมลนี้สมัครไว้แล้ว เข้าสู่ระบบแทน",
  PASSWORD_TOO_SHORT: "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร",
  INVALID_EMAIL: "รูปแบบอีเมลไม่ถูกต้อง",
  // session.create.before hook returned false: suspended / unregistered account
  FAILED_TO_CREATE_SESSION: "บัญชีนี้ถูกระงับ ติดต่อผู้ดูแลระบบ",
};
const authMessage = (e: { code?: string; message?: string } | null) =>
  (e?.code && authErrors[e.code]) || "เข้าสู่ระบบไม่สำเร็จ ลองใหม่อีกครั้ง";

function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-control border border-fault/40 bg-fault/6 px-3 py-2 text-sm text-fault">
      {message}
    </p>
  );
}

export function LoginForm({ next, googleEnabled }: { next?: string; googleEnabled: boolean }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const id = String(f.get("identifier")).trim();
    const password = String(f.get("password"));
    setBusy(true);
    setError(null);
    // Legacy users log in by username; email also works.
    const res = id.includes("@")
      ? await authClient.signIn.email({ email: id, password })
      : await authClient.signIn.username({ username: id, password });
    if (res.error) {
      setBusy(false);
      return setError(authMessage(res.error));
    }
    // refresh() so server layouts re-read the new session cookie.
    const roles = (res.data?.user as { roles?: string[] } | undefined)?.roles ?? [];
    router.replace(safeNext(next, roles.includes("admin") ? "/admin" : "/home"));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <FormError message={error} />
      <FormField label="ชื่อผู้ใช้หรืออีเมล" required>
        <Input name="identifier" autoComplete="username" autoFocus />
      </FormField>
      <FormField label="รหัสผ่าน" required>
        <Input name="password" type="password" autoComplete="current-password" />
      </FormField>
      <Button type="submit" loading={busy} className="mt-2">
        เข้าสู่ระบบ
      </Button>
      {googleEnabled && (
        <Button
          variant="secondary"
          onClick={() => authClient.signIn.social({ provider: "google", callbackURL: safeNext(next, "/home") })}
        >
          <GoogleLogo size={18} weight="bold" />
          เข้าสู่ระบบด้วย Google
        </Button>
      )}
      <p className="text-sm text-ink-2">
        ยังไม่มีบัญชี?{" "}
        <Link href="/register" className="font-medium text-ink underline underline-offset-4">
          สมัครสมาชิก
        </Link>
      </p>
    </form>
  );
}

type Errors = Partial<Record<"firstName" | "lastName" | "username" | "email" | "password" | "confirm", string>>;

export function validateRegister(v: Record<string, string>): Errors {
  const e: Errors = {};
  if (!v.firstName) e.firstName = "กรอกชื่อ";
  if (!v.lastName) e.lastName = "กรอกนามสกุล";
  if (!/^[a-zA-Z0-9_.]{3,30}$/.test(v.username ?? "")) e.username = "ใช้ a-z, 0-9, _ หรือ . ยาว 3 ถึง 30 ตัว";
  if (!/^\S+@\S+\.\S+$/.test(v.email ?? "")) e.email = "รูปแบบอีเมลไม่ถูกต้อง";
  if ((v.password ?? "").length < 8) e.password = "รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร";
  if (v.confirm !== v.password) e.confirm = "รหัสผ่านทั้งสองช่องไม่ตรงกัน";
  return e;
}

export function RegisterForm() {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const v = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, x]) => [k, String(x).trim()]));
    const found = validateRegister(v);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setError(null);
    const res = await authClient.signUp.email({
      email: v.email!,
      password: v.password!,
      username: v.username!,
      name: `${v.firstName} ${v.lastName}`,
      firstName: v.firstName,
      lastName: v.lastName,
    } as Parameters<typeof authClient.signUp.email>[0]);
    if (res.error) {
      setBusy(false);
      return setError(authMessage(res.error));
    }
    router.replace("/home");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
      <FormError message={error} />
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField label="ชื่อ" error={errors.firstName} required>
          <Input name="firstName" autoComplete="given-name" />
        </FormField>
        <FormField label="นามสกุล" error={errors.lastName} required>
          <Input name="lastName" autoComplete="family-name" />
        </FormField>
      </div>
      <FormField label="ชื่อผู้ใช้" hint="ใช้ตอนเข้าสู่ระบบ และแสดงบนตารางคะแนน" error={errors.username} required>
        <Input name="username" autoComplete="username" />
      </FormField>
      <FormField label="อีเมล" error={errors.email} required>
        <Input name="email" type="email" autoComplete="email" />
      </FormField>
      <FormField label="รหัสผ่าน" hint="อย่างน้อย 8 ตัวอักษร" error={errors.password} required>
        <Input name="password" type="password" autoComplete="new-password" />
      </FormField>
      <FormField label="ยืนยันรหัสผ่าน" error={errors.confirm} required>
        <Input name="confirm" type="password" autoComplete="new-password" />
      </FormField>
      <Button type="submit" loading={busy} className="mt-2">
        สมัครสมาชิก
      </Button>
      <p className="text-sm text-ink-2">
        มีบัญชีแล้ว?{" "}
        <Link href="/login" className="font-medium text-ink underline underline-offset-4">
          เข้าสู่ระบบ
        </Link>
      </p>
    </form>
  );
}
