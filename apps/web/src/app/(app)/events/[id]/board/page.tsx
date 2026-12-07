import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { Board } from "@/features/play/board";
import { errorCode, errorMessage } from "@/features/play/lib";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "โจทย์" };

export default async function BoardPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const { data, error } = await api.events({ id }).board.get();
  if (data) return <Board initial={data} />;
  if (["NOT_FOUND", "VALIDATION"].includes(errorCode(error) ?? "")) notFound();
  const code = errorCode(error);
  return (
    <Panel>
      <EmptyState
        title={code === "NO_TEAM" ? "ยังไม่มีทีม" : code === "EVENT_NOT_STARTED" ? "การแข่งขันยังไม่เริ่ม" : "เปิดหน้าโจทย์ไม่ได้"}
        description={errorMessage(error)}
        action={<ButtonLink href={code === "NOT_JOINED" ? "/events" : `/events/${id}`}>{code === "NO_TEAM" ? "ไปจัดทีม" : "กลับไปหน้าการแข่งขัน"}</ButtonLink>}
      />
    </Panel>
  );
}
