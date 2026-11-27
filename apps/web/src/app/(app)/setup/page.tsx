import type { Metadata } from "next";
import { Panel } from "@/components/ui/panel";
import { loadOrganizations, loadProfile } from "@/features/accounts/data";
import { PageTitle } from "@/features/accounts/page-title";
import { SetupForm } from "@/features/accounts/profile-forms";

export const metadata: Metadata = { title: "ตั้งค่าบัญชี" };

/** First sign-in (mostly Google users): choose a unique display name before anything else. */
export default async function SetupPage() {
  const [profile, orgs] = await Promise.all([loadProfile(), loadOrganizations()]);
  return (
    <div className="flex max-w-lg flex-col gap-6">
      <PageTitle title="ตั้งค่าบัญชี" description="ตั้งชื่อที่แสดงก่อนเริ่มแข่งหรือเรียน เปลี่ยนภายหลังได้ที่หน้าโปรไฟล์" back={false} />
      <Panel>
        <SetupForm profile={profile} orgs={orgs} />
      </Panel>
    </div>
  );
}
