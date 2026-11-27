import Link from "next/link";
import { ButtonLink } from "@/components/ui/button";
import type { SessionUser } from "@/lib/session";
import { ThemeToggle } from "./theme-toggle";
import { Wordmark } from "./wordmark";

const links = [
  { href: "/events", label: "การแข่งขัน" },
  { href: "/courses", label: "คอร์สเรียน" },
  { href: "/scoreboard", label: "ตารางคะแนน" },
];

export function PublicShell({ user, children }: { user: SessionUser | null; children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-4 sm:px-6 lg:px-8">
          <Wordmark />
          <nav aria-label="เมนูหลัก" className="hidden items-center gap-1 sm:flex">
            {links.map((l) => (
              <Link key={l.href} href={l.href} className="flex h-10 items-center rounded-control px-3 text-sm text-ink-2 hover:bg-raised hover:text-ink">
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            {user ? (
              <ButtonLink href={user.roles.includes("admin") ? "/admin" : "/home"} size="sm">
                ไปที่แดชบอร์ด
              </ButtonLink>
            ) : (
              <>
                <Link href="/register" className="hidden h-9 items-center rounded-control px-3 text-sm text-ink-2 hover:text-ink sm:flex">
                  สมัครสมาชิก
                </Link>
                <ButtonLink href="/login" size="sm">
                  เข้าสู่ระบบ
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">{children}</main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-6 text-sm text-ink-2 sm:flex-row sm:justify-between sm:px-6 lg:px-8">
          <p>CoE CTF ภาควิชาวิศวกรรมคอมพิวเตอร์ คณะวิศวกรรมศาสตร์ มหาวิทยาลัยสงขลานครินทร์</p>
          <p>แพลตฟอร์มฝึกและแข่งขันความปลอดภัยไซเบอร์</p>
        </div>
      </footer>
    </div>
  );
}
