import type { Metadata } from "next";
import { loadOrganizations, loadProfile } from "@/features/accounts/data";
import { SetupForm } from "@/features/accounts/profile-forms";

export const metadata: Metadata = { title: "ตั้งค่าบัญชี" };

/** First sign-in (mostly Google users): choose a unique display name before anything else. */
export default async function SetupPage() {
  const [profile, orgs] = await Promise.all([loadProfile(), loadOrganizations()]);
  return (
    <section
      aria-labelledby="setup-title"
      className="mx-auto flex w-full max-w-[40rem] flex-col gap-6 rounded-panel border border-line bg-surface px-5 py-6 sm:p-9"
    >
      <div>
        <h1 id="setup-title" className="font-display text-3xl font-bold">
          ตั้งค่าบัญชี
        </h1>
        <p className="mt-1 text-ink-2">ตั้งชื่อที่แสดงก่อนเริ่มแข่งหรือเรียน เปลี่ยนภายหลังได้ที่หน้าโปรไฟล์</p>
      </div>
      <SetupForm profile={profile} orgs={orgs} />
    </section>
  );
}
