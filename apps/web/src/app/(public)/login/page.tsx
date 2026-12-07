import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { env } from "@/env";
import { AuthCard, LoginForm } from "@/features/accounts/auth-forms";
import { safeNext } from "@/lib/redirect";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "เข้าสู่ระบบ" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  const user = await getSession();
  if (user) redirect(!user.name ? "/setup" : safeNext(next, user.roles.includes("admin") ? "/admin" : "/home"));
  return (
    <AuthCard current="login">
      <LoginForm next={next} googleEnabled={env.GOOGLE_ENABLED} initialError={error} />
    </AuthCard>
  );
}
