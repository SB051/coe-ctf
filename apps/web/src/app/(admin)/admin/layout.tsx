import type { Metadata } from "next";
import { AdminShell } from "@/components/shells/admin-shell";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: { default: "จัดการระบบ", template: "%s | จัดการระบบ CoE CTF" } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell user={await requireRole(["admin"])}>{children}</AdminShell>;
}
