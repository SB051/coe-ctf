import type { Metadata } from "next";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { Avatar } from "@/features/accounts/avatar";
import { loadOrganizations, loadProfile } from "@/features/accounts/data";
import { PageTitle } from "@/features/accounts/page-title";
import { OrganizationForm } from "@/features/accounts/profile-forms";

export const metadata: Metadata = { title: "สังกัด" };

export default async function OrganizationPage() {
  const [profile, orgs] = await Promise.all([loadProfile(), loadOrganizations()]);
  const org = profile.organization;
  return (
    <div className="flex max-w-lg flex-col gap-6">
      <PageTitle title="สังกัด" description="ทีมและตารางคะแนนแสดงสังกัดของคุณ" />
      <Panel title="สังกัดปัจจุบัน">
        {org ? (
          <div className="flex items-center gap-3">
            <Avatar url={org.logoUrl} name={org.name} size={56} />
            <div className="min-w-0">
              <p className="font-medium break-words">{org.name}</p>
              {org.description && <p className="text-sm text-ink-2">{org.description}</p>}
              {!org.active && <p className="text-sm text-warn-ink">สังกัดนี้ปิดใช้งานแล้ว เลือกสังกัดใหม่ได้ด้านล่าง</p>}
            </div>
          </div>
        ) : (
          <p className="text-ink-2">ยังไม่ได้เลือกสังกัด</p>
        )}
      </Panel>
      <Panel title={org ? "เปลี่ยนสังกัด" : "เลือกสังกัด"}>
        {orgs.length ? (
          <OrganizationForm profile={profile} orgs={orgs} />
        ) : (
          <EmptyState title="ยังไม่มีสังกัดให้เลือก" description="ผู้ดูแลระบบยังไม่ได้เพิ่มสังกัด ลองกลับมาอีกครั้งภายหลัง" />
        )}
      </Panel>
    </div>
  );
}
