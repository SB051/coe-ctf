import type { Metadata } from "next";
import { RolesPanel } from "@/features/admin-events/roles-panel";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "บทบาทในการแข่งขัน" };

export default async function EventRolesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const { data } = await api.admin.events({ id }).roles.get();
  return <RolesPanel eventId={id} rows={data ?? []} />;
}
