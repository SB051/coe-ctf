import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Panel } from "@/components/ui";
import { StatusBadge } from "@/features/admin-content/list-parts";
import { OrganizationForm } from "@/features/admin-content/organization-form";
import { StatusAction } from "@/features/admin-content/status-action";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "แก้ไขหน่วยงาน" };

export default async function EditOrganizationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const { data: org } = await api.admin.organizations({ id }).get();
  if (!org) notFound();
  return (
    <>
      <AdminPageHeader
        back={{ href: "/admin/organizations", label: "หน่วยงาน" }}
       
        title={org.name}
        actions={
          <>
            <StatusBadge status={org.status} />
            <StatusAction kind="organizations" id={org.id} name={org.name} status={org.status} labelled />
          </>
        }
      />
      <Panel title="ข้อมูลหน่วยงาน" className="max-w-2xl">
        <OrganizationForm org={org} />
      </Panel>
    </>
  );
}
