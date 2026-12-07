import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ChallengeForm } from "@/features/admin-content/challenge-form";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "สร้างโจทย์" };

export default async function NewChallengePage() {
  const { api } = await serverApi();
  const { data: categories } = await api.admin.categories.options.get();
  return (
    <>
      <AdminPageHeader
        back={{ href: "/admin/challenges", label: "คลังโจทย์" }}
        title="สร้างโจทย์" description="กรอกข้อมูลและคำตอบ แล้วนำไปใส่ในการแข่งขันหรือคอร์สได้" />
      <div className="max-w-3xl">
        <ChallengeForm categories={categories ?? []} />
      </div>
    </>
  );
}
