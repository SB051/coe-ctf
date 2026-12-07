import { Buildings, Key, PencilSimple } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { Note } from "@/components/ui/note";
import { Panel } from "@/components/ui/panel";
import { env } from "@/env";
import { Avatar } from "@/features/accounts/avatar";
import { loadProfile } from "@/features/accounts/data";
import { authMessage } from "@/features/accounts/messages";
import { LinkGoogleButton } from "@/features/accounts/profile-forms";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "โปรไฟล์" };

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-line py-2.5">
      <dt className="text-ink-2">{label}</dt>
      <dd className="min-w-0 text-right break-words">{children}</dd>
    </div>
  );
}

export default async function ProfilePage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  const p = await loadProfile();
  if (!p.name) redirect("/setup");
  const org = p.organization;
  const muted = (text: string) => <span className="text-ink-2">{text}</span>;

  return (
    <div className="mx-auto flex w-full max-w-[60rem] flex-col gap-6">
      {error && (
        <Note tone="fault" role="alert">
          {authMessage(error, "เชื่อมบัญชี Google ไม่สำเร็จ ลองใหม่อีกครั้ง")}
        </Note>
      )}
      <div className="flex flex-wrap items-center gap-5">
        <Avatar url={p.avatarUrl} name={p.name} size={80} />
        <div className="min-w-0 flex-[1_1_16rem]">
          <h1 className="font-display text-3xl font-bold break-words sm:text-4xl">{p.name}</h1>
          <p className="mt-0.5 break-words text-ink-2">{p.email}</p>
          {p.roles.includes("admin") && (
            <Badge tone="accent" className="mt-2">
              ผู้ดูแลระบบ
            </Badge>
          )}
        </div>
        <ButtonLink href="/profile/edit" variant="secondary" className="w-full sm:w-auto">
          <PencilSimple size={18} aria-hidden /> แก้ไขโปรไฟล์
        </ButtonLink>
      </div>

      <Panel title="ข้อมูลส่วนตัว">
        <dl>
          <Row label="ชื่อที่แสดง">{p.name}</Row>
          <Row label="ชื่อ-นามสกุล">
            {p.firstName} {p.lastName}
          </Row>
          <Row label="อีเมล">{p.email}</Row>
          <Row label="หมายเลขโทรศัพท์">{p.phoneNumber ? <span className="tabular-nums">{p.phoneNumber}</span> : muted("ยังไม่ได้ระบุ")}</Row>
        </dl>
      </Panel>

      <Panel
        title="สังกัด"
        actions={
          <ButtonLink href="/profile/organization" size="sm" variant="secondary">
            {org ? "เปลี่ยนสังกัด" : "เลือกสังกัด"}
          </ButtonLink>
        }
      >
        {org ? (
          <div className="flex items-center gap-3.5">
            {org.logoUrl ? (
              <Avatar url={org.logoUrl} name={org.name} size={48} />
            ) : (
              <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl bg-raised text-ink-2">
                <Buildings size={24} />
              </span>
            )}
            <div className="min-w-0">
              <p className="text-md font-semibold break-words">{org.name}</p>
              {org.description && <p className="text-label text-ink-2">{org.description}</p>}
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
            <Key size={18} aria-hidden /> {p.hasPassword ? "เปลี่ยนรหัสผ่าน" : "ตั้งรหัสผ่าน"}
          </ButtonLink>
        }
      >
        <dl>
          <Row label="ชื่อผู้ใช้">{p.username ? <span className="font-mono">{p.username}</span> : muted("ไม่มี (เข้าด้วย Google)")}</Row>
          <Row label="เข้าสู่ระบบด้วย">
            <span className="flex flex-wrap items-center justify-end gap-2">
              {p.hasPassword && <Badge tone="accent">รหัสผ่าน</Badge>}
              {p.providers.includes("google") && <Badge tone="accent">Google</Badge>}
              {!p.hasPassword && !p.providers.length && "-"}
              {env.GOOGLE_ENABLED && !p.providers.includes("google") && <LinkGoogleButton />}
            </span>
          </Row>
          <Row label="เข้าสู่ระบบล่าสุด">
            <span className="tabular-nums">{p.lastLoginAt ? formatDateTime(p.lastLoginAt) : "-"}</span>
          </Row>
          <Row label="สมัครเมื่อ">
            <span className="tabular-nums">{formatDateTime(p.createdAt)}</span>
          </Row>
        </dl>
      </Panel>
    </div>
  );
}
