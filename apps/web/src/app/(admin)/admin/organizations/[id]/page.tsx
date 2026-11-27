import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { ButtonLink, Panel } from "@/components/ui";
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
        title={org.name}
        actions={
          <>
            <ButtonLink href="/admin/organizations" variant="ghost">กลับไปรายการหน่วยงาน</ButtonLink>
            <StatusAction kind="organizations" id={org.id} name={org.name} status={org.status} />
          </>
        }
      />
      <Panel title="ข้อมูลหน่วยงาน" actions={<StatusBadge status={org.status} />} className="max-w-2xl">
        <OrganizationForm org={org} />
      </Panel>
    </>
  );
}
