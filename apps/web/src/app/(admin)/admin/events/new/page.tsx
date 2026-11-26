import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { EventForm } from "@/features/admin-events/event-form";

export const metadata: Metadata = { title: "สร้างการแข่งขัน" };

export default function NewEventPage() {
  return (
    <>
      <AdminPageHeader title="สร้างการแข่งขัน" description="ช่วงเวลาตั้งต้นเป็นค่าแนะนำ แก้ได้ทุกช่อง ระบบบันทึกตามที่กรอก" />
      {/* eslint-disable-next-line react-hooks/purity -- request-time default, rendered once on the server */}
      <EventForm now={Date.now()} />
    </>
  );
}
