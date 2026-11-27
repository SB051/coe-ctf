import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ButtonLink, Panel } from "@/components/ui";
import { UserForm } from "@/features/admin-users/user-form";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "สร้างบัญชี" };

export default async function NewAccountPage() {
  const { api } = await serverApi();
  const { data: orgs } = await api.admin.accounts.organizations.get();
  return (
    <>
      <AdminPageHeader
        title="สร้างบัญชี"
        description="บัญชีที่สร้างที่นี่ใช้งานได้ทันที ส่งชื่อผู้ใช้และรหัสผ่านให้เจ้าของบัญชี"
        actions={<ButtonLink href="/admin/accounts" variant="secondary">กลับไปรายชื่อ</ButtonLink>}
      />
      <Panel>
        <UserForm organizations={orgs ?? []} />
      </Panel>
    </>
  );
}
