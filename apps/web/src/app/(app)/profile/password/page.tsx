import type { Metadata } from "next";
import { Panel } from "@/components/ui/panel";
import { loadProfile } from "@/features/accounts/data";
import { PageTitle } from "@/features/accounts/page-title";
import { PasswordForm } from "@/features/accounts/profile-forms";

export const metadata: Metadata = { title: "รหัสผ่าน" };

export default async function PasswordPage() {
  const { hasPassword } = await loadProfile();
  return (
    <div className="flex max-w-lg flex-col gap-6">
      <PageTitle
        title={hasPassword ? "เปลี่ยนรหัสผ่าน" : "ตั้งรหัสผ่าน"}
        description={
          hasPassword
            ? "เมื่อเปลี่ยนแล้ว อุปกรณ์อื่นที่เข้าสู่ระบบอยู่จะถูกออกจากระบบ"
            : "บัญชีนี้เข้าสู่ระบบด้วย Google ตั้งรหัสผ่านเพื่อเข้าด้วยชื่อผู้ใช้หรืออีเมลได้ด้วย"
        }
      />
      <Panel>
        <PasswordForm hasPassword={hasPassword} />
      </Panel>
    </div>
  );
}
