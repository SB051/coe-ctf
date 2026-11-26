import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Panel } from "@/components/ui/panel";
import { env } from "@/env";
import { LoginForm } from "@/features/accounts/auth-forms";
import { safeNext } from "@/lib/redirect";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const user = await getSession();
  if (user) redirect(!user.name ? "/setup" : safeNext(next, user.roles.includes("admin") ? "/admin" : "/home"));
  return (
    <div className="mx-auto max-w-md px-4 py-10 sm:py-16">
      <h1 className="font-display text-2xl font-bold">เข้าสู่ระบบ</h1>
      <p className="mt-1 mb-6 text-ink-2">ใช้ชื่อผู้ใช้หรืออีเมลที่สมัครไว้</p>
      <Panel>
        <LoginForm next={next} googleEnabled={env.GOOGLE_ENABLED} initialError={error} />
      </Panel>
    </div>
  );
}
