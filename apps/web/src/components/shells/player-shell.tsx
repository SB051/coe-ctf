"use client";
import { GearSix, List, X } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";
import type { SessionUser } from "@/lib/session";
import { SignOutButton } from "./sign-out-button";
import { ThemeToggle } from "./theme-toggle";
import { Wordmark } from "./wordmark";

const nav = [
  { href: "/home", label: "หน้าหลัก" },
  { href: "/events", label: "การแข่งขัน" },
  { href: "/courses", label: "คอร์สเรียน" },
  // No course leaderboard page exists yet; the slot links the public event scoreboards instead.
  { href: "/scoreboard", label: "ตารางคะแนน" },
];

export function PlayerShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  // Remember which page the menu was opened on: navigating closes it with no effect needed.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const items = user.isContributor ? [...nav, { href: "/manage/events", label: "การแข่งขันที่ร่วมจัด" }] : nav;
  const links = items.map((n) => (
    <Link
      key={n.href}
      href={n.href}
      aria-current={isActive(n.href) ? "page" : undefined}
      className={cn(
        // Active = blue bar: under the item in the top bar, on its left in the mobile menu.
        "relative flex h-10 items-center rounded-control px-3 text-sm transition-colors duration-[120ms]",
        "after:absolute after:bg-accent max-md:after:inset-y-2 max-md:after:left-0 max-md:after:w-0.5 md:after:inset-x-3 md:after:-bottom-3 md:after:h-0.5",
        isActive(n.href) ? "font-medium text-ink after:block" : "text-ink-2 after:hidden hover:bg-raised hover:text-ink",
      )}
    >
      {n.label}
    </Link>
  ));

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4 sm:px-6 lg:px-8">
          <Wordmark href="/home" />
          <nav aria-label="เมนูหลัก" className="hidden items-center md:flex">{links}</nav>
          <div className="ml-auto hidden items-center gap-1 md:flex">
            <ThemeToggle />
            {user.roles.includes("admin") && (
              <Link href="/admin" className="flex h-10 items-center gap-2 rounded-control px-3 text-sm text-ink-2 hover:bg-raised hover:text-ink">
                <GearSix size={18} />
                จัดการระบบ
              </Link>
            )}
            <Link href="/profile" className="flex h-10 max-w-48 items-center truncate rounded-control px-3 text-sm text-ink hover:bg-raised">
              {user.name || user.username}
            </Link>
            <SignOutButton compact />
          </div>
          <ThemeToggle className="ml-auto md:hidden" />
          <button
            type="button"
            className="grid size-10 place-items-center rounded-control text-ink md:hidden"
            aria-expanded={open}
            aria-controls="player-menu"
            aria-label={open ? "ปิดเมนู" : "เปิดเมนู"}
            onClick={() => setOpenOn(open ? null : pathname)}
          >
            {open ? <X size={22} /> : <List size={22} />}
          </button>
        </div>
        {open && (
          <div id="player-menu" className="border-t border-line px-4 pb-4 md:hidden">
            <nav aria-label="เมนูหลัก" className="flex flex-col py-2">{links}</nav>
            <div className="flex flex-col border-t border-line pt-2">
              {user.roles.includes("admin") && (
                <Link href="/admin" className="flex h-10 items-center gap-2 px-3 text-sm text-ink-2">
                  <GearSix size={18} /> จัดการระบบ
                </Link>
              )}
              <Link href="/profile" className="flex h-10 items-center px-3 text-sm text-ink">
                {user.name || user.username}
              </Link>
              <SignOutButton />
            </div>
          </div>
        )}
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</main>
    </div>
  );
}
