import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AdminShell } from "@/components/shells/admin-shell";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: { default: "จัดการระบบ", template: "%s | จัดการระบบ CoE CTF" } };

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireRole(["admin"]);
  if (user.mustChangePassword) redirect("/profile/password");
  return <AdminShell user={user}>{children}</AdminShell>;
}
