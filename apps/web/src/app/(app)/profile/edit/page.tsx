import type { Metadata } from "next";
import { Panel } from "@/components/ui/panel";
import { loadOrganizations, loadProfile } from "@/features/accounts/data";
import { PageTitle } from "@/features/accounts/page-title";
import { AvatarUpload, ProfileForm } from "@/features/accounts/profile-forms";

export const metadata: Metadata = { title: "แก้ไขโปรไฟล์" };

export default async function EditProfilePage() {
  const [profile, orgs] = await Promise.all([loadProfile(), loadOrganizations()]);
  return (
    <div className="mx-auto flex w-full max-w-[48rem] flex-col gap-6">
      <PageTitle title="แก้ไขโปรไฟล์" />
      <Panel title="รูปโปรไฟล์">
        <AvatarUpload profile={profile} />
      </Panel>
      <Panel title="ข้อมูลส่วนตัว" description="ชื่อผู้ใช้และอีเมลเปลี่ยนเองไม่ได้ ติดต่อผู้ดูแลระบบหากต้องการแก้">
        <ProfileForm profile={profile} orgs={orgs} />
      </Panel>
    </div>
  );
}
