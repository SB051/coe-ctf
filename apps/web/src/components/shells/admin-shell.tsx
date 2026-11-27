"use client";
import {
  BookOpen, Buildings, CaretDoubleLeft, Flag, FolderSimple, Gauge, ImageSquare, List, PuzzlePiece, UsersThree, UserList, X,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import type { SessionUser } from "@/lib/session";
import { SignOutButton } from "./sign-out-button";
import { ThemeToggle } from "./theme-toggle";
import { Wordmark } from "./wordmark";

const groups: Array<{ label: string; items: Array<{ href: string; label: string; icon: Icon }> }> = [
  { label: "ภาพรวม", items: [{ href: "/admin", label: "แดชบอร์ด", icon: Gauge }] },
  {
    label: "การแข่งขัน",
    items: [
      { href: "/admin/events", label: "การแข่งขัน", icon: Flag },
      { href: "/admin/teams", label: "ทีม", icon: UsersThree },
      { href: "/admin/organizations", label: "หน่วยงาน", icon: Buildings },
    ],
  },
  {
    label: "เนื้อหา",
    items: [
      { href: "/admin/challenges", label: "คลังโจทย์", icon: PuzzlePiece },
      { href: "/admin/categories", label: "หมวดหมู่", icon: FolderSimple },
      { href: "/admin/courses", label: "คอร์สเรียน", icon: BookOpen },
      { href: "/admin/media", label: "ไฟล์สื่อ", icon: ImageSquare },
    ],
  },
  { label: "ผู้ใช้", items: [{ href: "/admin/accounts", label: "บัญชีผู้ใช้", icon: UserList }] },
];

const STORAGE_KEY = "coe.admin.sidebar-collapsed";

// Collapsed flag: localStorage when available, in-memory otherwise (private mode / blocked storage).
const listeners = new Set<() => void>();
let memoryCollapsed = false;
const readCollapsed = () => {
  try {
    return localStorage.getItem(STORAGE_KEY) === "1";
  } catch {
    return memoryCollapsed;
  }
};
const writeCollapsed = (v: boolean) => {
  memoryCollapsed = v;
  try {
    localStorage.setItem(STORAGE_KEY, v ? "1" : "0");
  } catch {}
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};

export function AdminShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribe, readCollapsed, () => false);
  // Drawer remembers the page it was opened on, so navigating closes it.
  const [drawerOn, setDrawerOn] = useState<string | null>(null);
  const drawer = drawerOn === pathname;
  const setDrawer = (v: boolean) => setDrawerOn(v ? pathname : null);

  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawerOn(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawer]);

  const toggle = () => writeCollapsed(!collapsed);

  const isActive = (href: string) => (href === "/admin" ? pathname === href : pathname === href || pathname.startsWith(`${href}/`));
  // The drawer (mobile) always shows labels; the rail only collapses at lg+.
  const rail = collapsed && !drawer;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className={cn("flex h-16 shrink-0 items-center px-4", rail && "lg:justify-center lg:px-0")}>
        <span className={cn(rail && "lg:hidden")}>
          <Wordmark href="/admin" />
        </span>
        <button type="button" onClick={() => setDrawer(false)} aria-label="ปิดเมนู" className="ml-auto grid size-10 place-items-center rounded-control text-ink lg:hidden">
          <X size={20} />
        </button>
      </div>
      <nav aria-label="เมนูจัดการระบบ" className="flex-1 overflow-y-auto px-3 pb-4">
        {groups.map((g) => (
          <div key={g.label} className="mt-4 first:mt-0">
            <p className={cn("px-3 pb-1 text-xs text-ink-2", rail && "lg:sr-only")}>{g.label}</p>
            <ul className="flex flex-col gap-0.5">
              {g.items.map(({ href, label, icon: I }) => {
                const active = isActive(href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      title={rail ? label : undefined}
                      className={cn(
                        "relative flex h-10 items-center gap-3 rounded-control px-3 text-sm transition-colors duration-[120ms]",
                        // Active = blue bar on the leading edge (DESIGN.md 3.4).
                        active ? "bg-raised font-medium text-ink before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:bg-accent" : "text-ink-2 hover:bg-raised hover:text-ink",
                        rail && "lg:justify-center lg:px-0",
                      )}
                    >
                      <I size={20} weight={active ? "fill" : "regular"} className={cn("shrink-0", active && "text-accent")} />
                      <span className={cn("truncate", rail && "lg:sr-only")}>{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="border-t border-line p-3">
        <Link href="/home" className={cn("flex h-10 items-center rounded-control px-3 text-sm text-ink-2 hover:bg-raised hover:text-ink", rail && "lg:sr-only")}>
          ไปหน้าผู้เล่น
        </Link>
        <p className={cn("truncate px-3 pt-2 text-xs text-ink-2", rail && "lg:sr-only")}>{user.name || user.username}</p>
        <ThemeToggle label={!rail} className={cn("hidden w-full justify-start lg:flex", rail && "justify-center")} />
        <SignOutButton compact={rail} className={cn("w-full", rail && "lg:justify-center lg:px-0")} />
        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? "ขยายแถบเมนู" : "ย่อแถบเมนู"}
          aria-pressed={collapsed}
          className="mt-1 hidden h-10 w-full items-center gap-2 rounded-control px-3 text-sm text-ink-2 hover:bg-raised hover:text-ink lg:flex"
        >
          <CaretDoubleLeft size={18} className={cn("transition-transform duration-[180ms]", collapsed && "rotate-180", rail && "mx-auto")} />
          <span className={cn(rail && "sr-only")}>ย่อแถบเมนู</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:flex">
      {/* desktop rail / sidebar */}
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 self-start border-r border-line bg-paper transition-[width] duration-[180ms] ease-snap lg:block", collapsed ? "w-16" : "w-60")}>
        {sidebar}
      </aside>
      {/* mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="ปิดเมนู" className="absolute inset-0 bg-black/60" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-line-strong bg-paper shadow-(--float-shadow)" aria-label="เมนูจัดการระบบ">
            {sidebar}
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-paper px-4 lg:hidden">
          <button type="button" onClick={() => setDrawer(true)} aria-label="เปิดเมนู" aria-expanded={drawer} className="grid size-10 place-items-center rounded-control text-ink">
            <List size={22} />
          </button>
          <Wordmark href="/admin" />
          <ThemeToggle className="ml-auto" />
        </div>
        <main id="main" className="w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
      </div>
    </div>
  );
}

/** Standard admin page header: title left, actions right. */
export function AdminPageHeader({ title, description, actions }: { title: string; description?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-xl font-semibold sm:text-2xl">{title}</h1>
        {description && <p className="mt-1 max-w-prose text-ink-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}
