"use client";
import { GoogleLogo } from "@phosphor-icons/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, pillClass } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/field";
import { Note } from "@/components/ui/note";
import { authClient } from "@/lib/auth-client";
import { safeNext } from "@/lib/redirect";
import { authMessage, validateRegister } from "./messages";

export function FormError({ message }: { message: string | null | undefined }) {
  if (!message) return null;
  return (
    <Note tone="fault" role="alert">
      {message}
    </Note>
  );
}

/** Card shared by /login and /register: one welcome title, pill links between the two pages. */
export function AuthCard({ current, children }: { current: "login" | "register"; children: React.ReactNode }) {
  const pages = [
    { key: "login", href: "/login", label: "เข้าสู่ระบบ" },
    { key: "register", href: "/register", label: "สมัครสมาชิก" },
  ] as const;
  return (
    <div className="flex justify-center pt-6 pb-12">
      <section aria-labelledby="auth-title" className="flex w-full max-w-[460px] flex-col gap-5 rounded-panel border border-line bg-surface px-5 py-6 sm:p-9">
        <div>
          <h1 id="auth-title" className="font-display text-3xl font-bold">
            ยินดีต้อนรับสู่ CoE CTF
          </h1>
          <p className="mt-1 text-ink-2">ใช้บัญชีเดียวสำหรับการแข่งขันและคอร์สเรียน</p>
        </div>
        <nav aria-label="เลือกการเข้าใช้" className="flex flex-wrap gap-1.5">
          {pages.map((p) => (
            <Link
              key={p.key}
              href={p.href}
              aria-current={p.key === current ? "page" : undefined}
              className={pillClass(p.key === current)}
            >
              {p.label}
            </Link>
          ))}
        </nav>
        {children}
      </section>
    </div>
  );
}

function GoogleButton({ next }: { next?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="secondary"
      className="w-full"
      loading={busy}
      onClick={() => {
        setBusy(true);
        void authClient.signIn.social({
          provider: "google",
          callbackURL: safeNext(next, "/home"),
          newUserCallbackURL: "/setup", // new Google users pick a display name first
          errorCallbackURL: "/login",
        });
      }}
    >
      <GoogleLogo size={18} weight="bold" />
      ดำเนินการต่อด้วย Google
    </Button>
  );
}

function OrDivider() {
  return (
    <div className="flex items-center gap-3 text-sm text-ink-2" aria-hidden>
      <span className="h-px flex-1 bg-line" />
      หรือ
      <span className="h-px flex-1 bg-line" />
    </div>
  );
}

export function LoginForm({ next, googleEnabled, initialError }: { next?: string; googleEnabled: boolean; initialError?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(initialError ? authMessage(initialError) : null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const id = String(f.get("identifier")).trim();
    const password = String(f.get("password"));
    if (!id || !password) return setError("กรอกชื่อผู้ใช้และรหัสผ่าน");
    setBusy(true);
    setError(null);
    // Legacy users log in by username; email also works.
    // Some legacy usernames contain "@", so an email attempt that fails falls back to the username.
    let res = id.includes("@")
      ? await authClient.signIn.email({ email: id, password })
      : await authClient.signIn.username({ username: id, password });
    if (res.error && id.includes("@")) res = await authClient.signIn.username({ username: id, password });
    if (res.error) {
      setBusy(false);
      return setError(authMessage(res.error.code));
    }
    const u = res.data?.user as { roles?: string[]; name?: string } | undefined;
    // refresh() so server layouts re-read the new session cookie.
    router.replace(!u?.name ? "/setup" : safeNext(next, u.roles?.includes("admin") ? "/admin" : "/home"));
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      {googleEnabled && (
        <>
          <GoogleButton next={next} />
          <OrDivider />
        </>
      )}
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <FormError message={error} />
        <FormField label="ชื่อผู้ใช้หรืออีเมล" required>
          <Input name="identifier" autoComplete="username" autoCapitalize="none" autoFocus />
        </FormField>
        <FormField label="รหัสผ่าน" required>
          <Input name="password" type="password" autoComplete="current-password" />
        </FormField>
        <Button type="submit" loading={busy} className="mt-1 w-full">
          เข้าสู่ระบบ
        </Button>
      </form>
    </div>
  );
}

type Errors = ReturnType<typeof validateRegister>;

export function RegisterForm({ googleEnabled }: { googleEnabled: boolean }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const raw = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, x]) => [k, String(x)]));
    // trim everything except passwords
    const v = Object.fromEntries(Object.entries(raw).map(([k, x]) => [k, k === "password" || k === "confirm" ? x : x.trim()]));
    const found = validateRegister(v);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true);
    setError(null);
    const res = await authClient.signUp.email({
      email: v.email!,
      password: v.password!,
      username: v.username!,
      name: v.name!,
      firstName: v.firstName,
      lastName: v.lastName,
    } as Parameters<typeof authClient.signUp.email>[0]);
    if (res.error) {
      setBusy(false);
      const code = res.error.code?.toUpperCase();
      // put duplicate errors next to their field
      if (code === "USERNAME_IS_ALREADY_TAKEN") return setErrors({ username: authMessage(code) });
      if (code === "DISPLAY_NAME_TAKEN") return setErrors({ name: authMessage(code) });
      if (code?.startsWith("USER_ALREADY_EXISTS")) return setErrors({ email: authMessage(code) });
      return setError(authMessage(code, "สมัครสมาชิกไม่สำเร็จ ลองใหม่อีกครั้ง"));
    }
    router.replace("/home");
    router.refresh();
  }

  return (
    <div className="flex flex-col gap-5">
      {googleEnabled && (
        <>
          <GoogleButton />
          <OrDivider />
        </>
      )}
      <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
        <FormError message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField label="ชื่อ" error={errors.firstName} required>
            <Input name="firstName" autoComplete="given-name" maxLength={128} />
          </FormField>
          <FormField label="นามสกุล" error={errors.lastName} required>
            <Input name="lastName" autoComplete="family-name" maxLength={128} />
          </FormField>
        </div>
        <FormField label="ชื่อที่แสดง" hint="ชื่อแฮกเกอร์ของคุณ แสดงบนตารางคะแนน ห้ามซ้ำกับคนอื่น" error={errors.name} required>
          <Input name="name" autoComplete="nickname" maxLength={255} />
        </FormField>
        <FormField label="ชื่อผู้ใช้" hint="ใช้ตอนเข้าสู่ระบบ a-z, 0-9, _ หรือ . ยาว 3 ถึง 30 ตัว" error={errors.username} required>
          <Input name="username" autoComplete="username" autoCapitalize="none" maxLength={30} />
        </FormField>
        <FormField label="อีเมล" error={errors.email} required>
          <Input name="email" type="email" autoComplete="email" maxLength={128} />
        </FormField>
        <FormField label="รหัสผ่าน" hint="อย่างน้อย 8 ตัวอักษร" error={errors.password} required>
          <Input name="password" type="password" autoComplete="new-password" maxLength={128} />
        </FormField>
        <FormField label="ยืนยันรหัสผ่าน" error={errors.confirm} required>
          <Input name="confirm" type="password" autoComplete="new-password" maxLength={128} />
        </FormField>
        <Button type="submit" loading={busy} className="mt-1 w-full">
          สร้างบัญชี
        </Button>
      </form>
    </div>
  );
}
