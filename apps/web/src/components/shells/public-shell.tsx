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
    <div className="group flex min-h-dvh flex-col">
      <header className="border-b border-line bg-paper">
        <div className="mx-auto flex h-17 max-w-7xl items-center gap-3 px-4 md:gap-6 md:px-10 group-has-[[data-wide]]:max-w-[120rem] group-has-[[data-wide]]:xl:px-16">
          <Wordmark />
          <nav aria-label="เมนูหลัก" className="hidden items-center gap-1 md:flex">
            {links.map((l) => (
              <Link
                key={l.href}
                href={l.href}
                className="flex h-10 items-center rounded-lg px-3.5 text-base font-medium whitespace-nowrap text-ink-2 transition-colors duration-120 hover:bg-raised hover:text-ink"
              >
                {l.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <ThemeToggle />
            {user ? (
              <ButtonLink href={user.roles.includes("admin") ? "/admin" : "/home"}>ไปที่แดชบอร์ด</ButtonLink>
            ) : (
              <>
                <ButtonLink href="/login" variant="secondary" className="max-sm:hidden">
                  เข้าสู่ระบบ
                </ButtonLink>
                <ButtonLink href="/register" className="max-sm:hidden">
                  สมัครสมาชิก
                </ButtonLink>
                {/* Phones: one button; the login page links to registration. */}
                <ButtonLink href="/login" className="sm:hidden">
                  เข้าสู่ระบบ
                </ButtonLink>
              </>
            )}
          </div>
        </div>
      </header>
      {/* One page container for every public page; a page with a [data-wide] root (projector scoreboard) widens it. */}
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 md:px-10 has-[>[data-wide]]:max-w-[120rem] has-[>[data-wide]]:xl:px-16">
        {children}
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-x-4 gap-y-1 px-4 py-6 text-label text-ink-2 md:px-10 group-has-[[data-wide]]:max-w-[120rem] group-has-[[data-wide]]:xl:px-16">
          <p>CoE CTF ภาควิชาวิศวกรรมคอมพิวเตอร์ คณะวิศวกรรมศาสตร์ มหาวิทยาลัยสงขลานครินทร์</p>
          <p>แพลตฟอร์มฝึกและแข่งขันความปลอดภัยไซเบอร์</p>
        </div>
      </footer>
    </div>
  );
}
