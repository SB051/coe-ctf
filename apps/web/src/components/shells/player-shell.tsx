"use client";
import { BookOpen, ClipboardText, Flag, GearSix, House, List, Trophy, User, X } from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/cn";
import type { SessionUser } from "@/lib/session";
import { SignOutButton } from "./sign-out-button";
import { ThemeToggle } from "./theme-toggle";
import { Wordmark } from "./wordmark";

const nav: Array<{ href: string; label: string; icon: Icon }> = [
  { href: "/home", label: "หน้าหลัก", icon: House },
  { href: "/events", label: "การแข่งขัน", icon: Flag },
  { href: "/courses", label: "คอร์สเรียน", icon: BookOpen },
  // No course leaderboard page exists yet; the slot links the public event scoreboards instead.
  { href: "/scoreboard", label: "ตารางคะแนน", icon: Trophy },
];

export function PlayerShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  // Remember which page the menu was opened on: navigating closes it with no effect needed.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  const name = user.name || user.username || "โปรไฟล์";
  const isAdmin = user.roles.includes("admin");

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpenOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const items = user.isContributor ? [...nav, { href: "/manage/events", label: "การแข่งขันที่ร่วมจัด", icon: ClipboardText }] : nav;

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-paper">
        <div className="mx-auto flex h-17 max-w-7xl items-center gap-3 px-4 md:px-10 lg:gap-5">
          <Wordmark href="/home" />
          {/* Desktop: pill group, current page on surface-2 (DESIGN.md 7). */}
          <nav aria-label="เมนูหลัก" className="hidden items-center gap-1 rounded-xl bg-surface p-1 lg:flex">
            {items.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                aria-current={isActive(n.href) ? "page" : undefined}
                className={cn(
                  "flex h-10 items-center rounded-lg px-3.5 text-base whitespace-nowrap transition-colors duration-120",
                  isActive(n.href) ? "bg-raised font-semibold text-ink" : "font-medium text-ink-2 hover:text-ink",
                )}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            {isAdmin && (
              <Link href="/admin" className="hidden h-10 items-center gap-2 rounded-control px-3.5 text-label font-semibold text-ink transition-colors duration-120 hover:bg-raised lg:flex">
                <GearSix size={18} aria-hidden />
                จัดการระบบ
              </Link>
            )}
            <ThemeToggle />
            <Link
              href="/profile"
              className="hidden h-11 max-w-56 items-center gap-2 rounded-control border border-line py-0 pr-3 pl-1.5 text-label font-medium text-ink transition-colors duration-120 hover:bg-raised lg:flex"
            >
              <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-raised font-semibold">
                {name.slice(0, 1).toUpperCase()}
              </span>
              <span className="truncate">{name}</span>
            </Link>
            <SignOutButton compact className="size-11 justify-center text-ink-2 max-lg:hidden" />
            <button
              type="button"
              className="grid size-11 place-items-center rounded-control border border-line text-ink lg:hidden"
              aria-expanded={open}
              aria-controls="player-menu"
              aria-label="เปิดเมนู"
              onClick={() => setOpenOn(pathname)}
            >
              <List size={22} />
            </button>
          </div>
        </div>
      </header>
      {/* Phones and tablets: drawer from the right over a scrim. */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="ปิดเมนู" tabIndex={-1} className="absolute inset-0 bg-scrim" onClick={() => setOpenOn(null)} />
          <div id="player-menu" className="absolute inset-y-0 right-0 flex w-75 max-w-[86vw] flex-col gap-1 overflow-y-auto border-l border-line bg-paper p-3">
            <div className="flex h-13 items-center justify-between pl-2">
              <span className="text-base font-semibold">เมนู</span>
              <button type="button" onClick={() => setOpenOn(null)} aria-label="ปิดเมนู" className="grid size-11 place-items-center rounded-control text-ink hover:bg-raised">
                <X size={22} />
              </button>
            </div>
            <nav aria-label="เมนูหลัก" className="flex flex-col gap-1">
              {items.map(({ href, label, icon: I }) => (
                <Link
                  key={href}
                  href={href}
                  aria-current={isActive(href) ? "page" : undefined}
                  className={cn("flex h-13 items-center gap-3 rounded-control px-4 text-md text-ink", isActive(href) ? "bg-raised font-semibold" : "font-medium hover:bg-raised")}
                >
                  <I size={22} aria-hidden className="shrink-0" />
                  {label}
                </Link>
              ))}
            </nav>
            <span aria-hidden className="my-2 h-px bg-line" />
            <Link href="/profile" aria-current={isActive("/profile") ? "page" : undefined} className="flex h-13 items-center gap-3 rounded-control px-4 text-md text-ink hover:bg-raised">
              <User size={22} aria-hidden className="shrink-0" />
              <span className="truncate">{name}</span>
            </Link>
            {isAdmin && (
              <Link href="/admin" className="flex h-13 items-center gap-3 rounded-control px-4 text-md text-ink hover:bg-raised">
                <GearSix size={22} aria-hidden className="shrink-0" />
                จัดการระบบ
              </Link>
            )}
            <SignOutButton className="h-13 px-4 text-md text-ink" />
          </div>
        </div>
      )}
      <main id="main" className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-16 md:px-10 md:pt-8">{children}</main>
    </div>
  );
}
