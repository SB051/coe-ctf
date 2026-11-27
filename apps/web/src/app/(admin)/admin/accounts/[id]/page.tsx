import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, ButtonLink, Panel } from "@/components/ui";
import { roleLabel, statusLabel, statusTone } from "@/features/admin-users/logic";
import { UserActions } from "@/features/admin-users/user-actions";
import { UserForm } from "@/features/admin-users/user-form";
import { serverApi } from "@/lib/api-server";
import { formatDateTime } from "@/lib/format";
import { requireRole } from "@/lib/session";

export const metadata: Metadata = { title: "รายละเอียดผู้ใช้" };

export default async function AccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const [me, { data: u, error }, { data: orgs }] = await Promise.all([
    requireRole(["admin"]),
    api.admin.accounts({ id }).get(),
    api.admin.accounts.organizations.get(),
  ]);
  // 404 unknown id, 422 malformed id (thrown ApiErrors are not in the Eden error union).
  if ([404, 422].includes(Number(error?.status))) notFound();
  if (error || !u) throw new Error("โหลดข้อมูลผู้ใช้ไม่สำเร็จ");
  // The user's current org stays selectable even if it was deactivated later.
  const organizations = u.organization && !orgs?.some((o) => o.id === u.organization!.id) ? [...(orgs ?? []), u.organization] : (orgs ?? []);

  const facts: Array<[string, React.ReactNode]> = [
    ["ชื่อผู้ใช้", <span key="u" className="font-mono">{u.username ?? "-"}</span>],
    ["สถานะ", <Badge key="s" tone={statusTone[u.status]}>{statusLabel[u.status]}</Badge>],
    ["บทบาท", u.roles.map((r) => roleLabel[r]).join(", ")],
    ["หน่วยงาน", u.organization?.name ?? "ไม่ได้เลือก"],
    ["เข้าสู่ระบบล่าสุด", u.lastLoginAt ? formatDateTime(u.lastLoginAt) : "ยังไม่เคยเข้าสู่ระบบ"],
    ["สร้างเมื่อ", formatDateTime(u.createdAt)],
    ["แก้ไขล่าสุด", formatDateTime(u.updatedAt)],
  ];

  return (
    <>
      <AdminPageHeader
        title={u.name || u.username || "ผู้ใช้"}
        description={u.email}
        actions={<ButtonLink href="/admin/accounts" variant="secondary">กลับไปรายชื่อ</ButtonLink>}
      />
      <div className="flex flex-col gap-6">
        <Panel title="ข้อมูลบัญชี">
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[max-content_1fr]">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-sm text-ink-2">{k}</dt>
                <dd className="-mt-2 sm:mt-0">{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>
        <Panel title="จัดการบัญชี">
          <UserActions user={u} isSelf={u.id === me.id} />
        </Panel>
        <Panel title="แก้ไขข้อมูล" description="รหัสผ่านแก้ที่นี่ไม่ได้ ใช้ปุ่มรีเซ็ตรหัสผ่านด้านบน">
          <UserForm
            key={u.updatedAt.toString()}
            userId={u.id}
            organizations={organizations}
            initial={{ ...u, username: u.username ?? "", organizationId: u.organization?.id ?? "" }}
          />
        </Panel>
      </div>
    </>
  );
}
