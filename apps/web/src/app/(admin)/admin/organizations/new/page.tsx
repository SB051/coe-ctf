import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Panel } from "@/components/ui";
import { OrganizationForm } from "@/features/admin-content/organization-form";

export const metadata: Metadata = { title: "สร้างหน่วยงาน" };

export default function NewOrganizationPage() {
  return (
    <>
      <AdminPageHeader
        back={{ href: "/admin/organizations", label: "หน่วยงาน" }}
        title="สร้างหน่วยงาน" />
      <Panel title="ข้อมูลหน่วยงาน" className="max-w-2xl">
        <OrganizationForm />
      </Panel>
    </>
  );
}
