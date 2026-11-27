import type { Metadata } from "next";
import { CompetitorsTable } from "@/features/admin-events/sections";
import { getEvent } from "@/features/admin-events/server";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "ผู้เข้าแข่งขัน" };

export default async function EventCompetitorsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const [event, { data }] = await Promise.all([getEvent(id), api.admin.events({ id }).competitors.get()]);
  return <CompetitorsTable rows={data ?? []} teamEvent={event.type === "team"} />;
}
