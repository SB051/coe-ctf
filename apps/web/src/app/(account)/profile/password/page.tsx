import type { Metadata } from "next";
import { Panel } from "@/components/ui/panel";
import { loadProfile } from "@/features/accounts/data";
import { PageTitle } from "@/features/accounts/page-title";
import { PasswordForm } from "@/features/accounts/profile-forms";

export const metadata: Metadata = { title: "รหัสผ่าน" };

export default async function PasswordPage() {
  const { hasPassword, mustChangePassword } = await loadProfile();
  return (
    <div className="mx-auto flex w-full max-w-[40rem] flex-col gap-6">
      <PageTitle
        title={hasPassword ? "เปลี่ยนรหัสผ่าน" : "ตั้งรหัสผ่าน"}
        description={
          mustChangePassword
            ? "ผู้ดูแลระบบรีเซ็ตรหัสผ่านของบัญชีนี้ ตั้งรหัสผ่านใหม่ก่อนใช้งานต่อ ช่องรหัสผ่านปัจจุบันใช้รหัสที่ได้รับจากผู้ดูแล"
            : hasPassword
              ? "เมื่อเปลี่ยนแล้ว อุปกรณ์อื่นที่เข้าสู่ระบบอยู่จะถูกออกจากระบบ"
              : "บัญชีนี้เข้าสู่ระบบด้วย Google ตั้งรหัสผ่านเพื่อเข้าด้วยชื่อผู้ใช้หรืออีเมลได้ด้วย"
        }
        back={!mustChangePassword}
      />
      <Panel>
        <PasswordForm hasPassword={hasPassword} forced={mustChangePassword} />
      </Panel>
    </div>
  );
}
