import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Panel } from "@/components/ui/panel";
import { env } from "@/env";
import { RegisterForm } from "@/features/accounts/auth-forms";
import { getSession } from "@/lib/session";

export const metadata: Metadata = { title: "สมัครสมาชิก" };

export default async function RegisterPage() {
  if (await getSession()) redirect("/home");
  return (
    <div className="mx-auto max-w-lg px-4 py-10 sm:py-16">
      <h1 className="font-display text-2xl font-bold">สมัครสมาชิก</h1>
      <p className="mt-1 mb-6 text-ink-2">
        <span className="inline-block">สมัครครั้งเดียว</span> <span className="inline-block">ใช้ได้ทั้งการแข่งขันและคอร์สเรียน</span>
      </p>
      <Panel>
        <RegisterForm googleEnabled={env.GOOGLE_ENABLED} />
      </Panel>
    </div>
  );
}
