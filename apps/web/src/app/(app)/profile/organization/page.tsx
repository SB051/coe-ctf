import { Buildings } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Note } from "@/components/ui/note";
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
    <div className="mx-auto flex w-full max-w-[40rem] flex-col gap-6">
      <PageTitle title="สังกัด" description="ทีมและตารางคะแนนแสดงสังกัดของคุณ" />
      <Panel title="สังกัดปัจจุบัน">
        {org ? (
          <div className="flex flex-col gap-4">
            <div className="flex items-center gap-3.5">
              {org.logoUrl ? (
                <Avatar url={org.logoUrl} name={org.name} size={48} />
              ) : (
                <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-raised text-ink-2">
                  <Buildings size={24} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-md font-semibold break-words">{org.name}</p>
                {org.description && <p className="text-label text-ink-2">{org.description}</p>}
              </div>
              {!org.active && <Badge>ปิดใช้งานแล้ว</Badge>}
            </div>
            {!org.active && <Note tone="warn">สังกัดนี้ปิดใช้งานแล้ว เลือกสังกัดใหม่ได้ด้านล่าง</Note>}
          </div>
        ) : (
          <p className="text-ink-2">ยังไม่ได้เลือกสังกัด</p>
        )}
      </Panel>
      <Panel title={org ? "เปลี่ยนสังกัด" : "เลือกสังกัด"}>
        {orgs.length ? (
          <OrganizationForm profile={profile} orgs={orgs} />
        ) : (
          <EmptyState icon={Buildings} title="ยังไม่มีสังกัดให้เลือก" description="ผู้ดูแลระบบยังไม่ได้เพิ่มสังกัด ลองกลับมาอีกครั้งภายหลัง" />
        )}
      </Panel>
    </div>
  );
}
