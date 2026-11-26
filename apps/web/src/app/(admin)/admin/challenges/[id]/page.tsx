import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ButtonLink, Panel } from "@/components/ui";
import { AnswerCheck } from "@/features/admin-content/answer-check";
import { ChallengeFiles } from "@/features/admin-content/challenge-files";
import { ChallengeForm } from "@/features/admin-content/challenge-form";
import { StatusBadge } from "@/features/admin-content/list-parts";
import { StatusAction } from "@/features/admin-content/status-action";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "แก้ไขโจทย์" };

export default async function EditChallengePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const [{ data: c }, { data: categories }] = await Promise.all([api.admin.challenges({ id }).get(), api.admin.categories.options.get()]);
  if (!c) notFound();

  return (
    <>
      <AdminPageHeader
        title={c.name}
        actions={
          <>
            <ButtonLink href="/admin/challenges" variant="ghost">กลับไปคลังโจทย์</ButtonLink>
            <StatusAction kind="challenges" id={c.id} name={c.name} status={c.status} />
          </>
        }
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
        <Panel title="ข้อมูลโจทย์" actions={<StatusBadge status={c.status} />}>
          <ChallengeForm challenge={c} categories={categories ?? []} />
        </Panel>
        <div className="flex min-w-0 flex-col gap-6">
          <Panel title="ไฟล์โจทย์" description={`${c.resources.length} ไฟล์`} flush>
            <ChallengeFiles challengeId={c.id} files={c.resources} />
          </Panel>
          <Panel title="ทดสอบคำตอบ" description="ตรวจว่าคำตอบที่ผู้เล่นจะส่งตรงกับที่ตั้งไว้">
            <AnswerCheck challengeId={c.id} answerType={c.answerType} />
          </Panel>
        </div>
      </div>
    </>
  );
}
