import type { Metadata } from "next";
import { ChallengesPanel } from "@/features/admin-events/challenges-panel";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "โจทย์และคะแนน" };

export default async function EventChallengesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const { data } = await api.admin.events({ id }).challenges.get();
  return <ChallengesPanel eventId={id} rows={data ?? []} />;
}
