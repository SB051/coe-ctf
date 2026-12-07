import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { env } from "@/env";
import { AuthCard, RegisterForm } from "@/features/accounts/auth-forms";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "สมัครสมาชิก" };

export default async function RegisterPage() {
  if (await getSession()) redirect("/home");
  return (
    <AuthCard current="register">
      <RegisterForm googleEnabled={env.GOOGLE_ENABLED} />
    </AuthCard>
  );
}
