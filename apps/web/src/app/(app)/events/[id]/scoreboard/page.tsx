import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { errorCode, errorMessage } from "@/features/play/lib";
import { ScoreboardView } from "@/features/play/scoreboard-view";
import { serverApi } from "@/lib/api-server";
import { requireUser } from "@/lib/session";

export const metadata: Metadata = { title: "ตารางคะแนน" };

export default async function ScoreboardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireUser();
  const { api } = await serverApi();
  const { data, error } = await api.events({ id }).scoreboard.get();
  if (data) return <ScoreboardView initial={data} source="player" meId={user.id} />;
  if (["NOT_FOUND", "VALIDATION"].includes(errorCode(error) ?? "")) notFound();
  return (
    <Panel>
      <EmptyState title="ดูตารางคะแนนไม่ได้" description={errorMessage(error)} action={<ButtonLink href={`/events/${id}`}>ไปหน้าการแข่งขัน</ButtonLink>} />
    </Panel>
  );
}
