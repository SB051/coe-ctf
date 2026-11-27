import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ButtonLink, Panel } from "@/components/ui";
import { ChallengeForm } from "@/features/admin-content/challenge-form";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "สร้างโจทย์" };

export default async function NewChallengePage() {
  const { api } = await serverApi();
  const { data: categories } = await api.admin.categories.options.get();
  return (
    <>
      <AdminPageHeader title="สร้างโจทย์" actions={<ButtonLink href="/admin/challenges" variant="ghost">กลับไปคลังโจทย์</ButtonLink>} />
      <Panel className="max-w-3xl">
        <ChallengeForm categories={categories ?? []} />
      </Panel>
    </>
  );
}
