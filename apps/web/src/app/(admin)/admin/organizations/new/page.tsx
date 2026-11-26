import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ButtonLink, Panel } from "@/components/ui";
import { OrganizationForm } from "@/features/admin-content/organization-form";

export const metadata: Metadata = { title: "สร้างหน่วยงาน" };

export default function NewOrganizationPage() {
  return (
    <>
      <AdminPageHeader title="สร้างหน่วยงาน" actions={<ButtonLink href="/admin/organizations" variant="ghost">กลับไปรายการหน่วยงาน</ButtonLink>} />
      <Panel className="max-w-2xl">
        <OrganizationForm />
      </Panel>
    </>
  );
}
