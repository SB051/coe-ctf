import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Panel } from "@/components/ui/panel";
import { env } from "@/env";
import { FormError } from "@/features/accounts/auth-forms";
import { Avatar } from "@/features/accounts/avatar";
import { loadProfile } from "@/features/accounts/data";
import { authMessage } from "@/features/accounts/messages";
import { LinkGoogleButton } from "@/features/accounts/profile-forms";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "โปรไฟล์" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 py-3 sm:grid-cols-[10rem_1fr] sm:gap-4">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const p = await loadProfile();
  if (!p.name) redirect("/setup");
  const org = p.organization;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {error && <FormError message={authMessage(error, "เชื่อมบัญชี Google ไม่สำเร็จ ลองใหม่อีกครั้ง")} />}
      <div className="flex flex-wrap items-center gap-4">
        <Avatar url={p.avatarUrl} name={p.name} size={88} />
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-xl font-semibold break-words sm:text-2xl">{p.name}</h1>
          <p className="text-ink-2">
            {p.firstName} {p.lastName}
          </p>
          {p.roles.includes("admin") && <Badge tone="signal" className="mt-1">ผู้ดูแลระบบ</Badge>}
        </div>
        <ButtonLink href="/profile/edit" variant="secondary" className="w-full sm:w-auto">
          แก้ไขโปรไฟล์
        </ButtonLink>
      </div>

      <Panel title="ข้อมูลส่วนตัว">
        <dl className="-my-3 divide-y divide-line">
          <Row label="ชื่อ-นามสกุล">
            {p.firstName} {p.lastName}
          </Row>
          <Row label="อีเมล">{p.email}</Row>
          <Row label="หมายเลขโทรศัพท์">{p.phoneNumber || <span className="text-ink-2">ยังไม่ได้ระบุ</span>}</Row>
        </dl>
      </Panel>

      <Panel title="สังกัด" actions={<ButtonLink href="/profile/organization" size="sm" variant="secondary">{org ? "เปลี่ยนสังกัด" : "เลือกสังกัด"}</ButtonLink>}>
        {org ? (
          <div className="flex items-center gap-3">
            {org.logoUrl && <Avatar url={org.logoUrl} name={org.name} size={48} />}
            <div className="min-w-0">
              <p className="font-medium break-words">{org.name}</p>
              {org.description && <p className="text-sm text-ink-2">{org.description}</p>}
            </div>
          </div>
        ) : (
          <p className="text-ink-2">ยังไม่ได้เลือกสังกัด</p>
        )}
      </Panel>

      <Panel
        title="บัญชีและการเข้าสู่ระบบ"
        actions={
          <ButtonLink href="/profile/password" size="sm" variant="secondary">
            {p.hasPassword ? "เปลี่ยนรหัสผ่าน" : "ตั้งรหัสผ่าน"}
          </ButtonLink>
        }
      >
        <dl className="-my-3 divide-y divide-line">
          <Row label="ชื่อผู้ใช้">{p.username ? <span className="font-mono">{p.username}</span> : <span className="text-ink-2">ไม่มี (เข้าด้วย Google)</span>}</Row>
          <Row label="วิธีเข้าสู่ระบบ">
            <span className="flex flex-wrap gap-2">
              {p.hasPassword && <Badge>รหัสผ่าน</Badge>}
              {p.providers.includes("google") && <Badge tone="ch4">Google</Badge>}
              {!p.hasPassword && !p.providers.length && "-"}
              {env.GOOGLE_ENABLED && !p.providers.includes("google") && <LinkGoogleButton />}
            </span>
          </Row>
          <Row label="เข้าสู่ระบบล่าสุด">{p.lastLoginAt ? formatDateTime(p.lastLoginAt) : "-"}</Row>
          <Row label="สมัครเมื่อ">{formatDateTime(p.createdAt)}</Row>
        </dl>
      </Panel>
    </div>
  );
}
