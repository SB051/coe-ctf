import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Panel } from "@/components/ui";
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
        back={{ href: "/admin/challenges", label: "คลังโจทย์" }}
       
        title={c.name}
        actions={
          <>
            <StatusBadge status={c.status} />
            <StatusAction kind="challenges" id={c.id} name={c.name} status={c.status} labelled />
          </>
        }
      />
      <div className="flex flex-wrap items-start gap-6">
        <div className="min-w-0 flex-[999_1_35rem]">
          <ChallengeForm challenge={c} categories={categories ?? []} />
        </div>
        <div className="flex min-w-0 flex-[1_1_20rem] flex-col gap-4">
          <Panel title="ไฟล์โจทย์" description={`${c.resources.length} ไฟล์ · ผู้เล่นดาวน์โหลดได้จากหน้าต่างโจทย์`} flush>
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
