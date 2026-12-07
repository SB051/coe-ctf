import type { Metadata } from "next";
import { EventForm } from "@/features/admin-events/event-form";
import { getEvent } from "@/features/admin-events/server";

export const metadata: Metadata = { title: "ตั้งค่าการแข่งขัน" };

export default async function EventSettingsPage({ params }: { params: Promise<{ id: string }> }) {
  const event = await getEvent((await params).id);
  // eslint-disable-next-line react-hooks/purity -- request-time clock, rendered once on the server
  return <EventForm event={event} now={Date.now()} />;
}
