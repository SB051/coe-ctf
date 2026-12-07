"use client";
import {
  ArrowLeft, ArrowUUpLeft, BookOpen, Buildings, CaretDoubleLeft, Flag, FolderSimple, Gauge, ImageSquare, List, PuzzlePiece, UsersThree, UserList, X,
} from "@phosphor-icons/react";
import type { Icon } from "@phosphor-icons/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Badge } from "@/components/ui/badge";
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
  const name = user.name || user.username || "โปรไฟล์";
  // Rows share one look; the rail centres the icon and hides the label (still read by screen readers).
  const row = cn("flex min-h-11 w-full items-center gap-3 rounded-control px-3 text-base transition-colors duration-120", rail && "lg:justify-center lg:px-0");

  const sidebar = (
    <div className="flex h-full flex-col px-3 py-3.5">
      <div className={cn("mb-2.5 flex items-center gap-2.5 px-1.5", rail && "lg:justify-center lg:px-0")}>
        <Wordmark href="/admin" textClassName={rail ? "lg:sr-only" : undefined} />
        <span className={cn(rail && "lg:hidden")}>
          <Badge>ผู้ดูแล</Badge>
        </span>
        <button type="button" onClick={() => setDrawer(false)} aria-label="ปิดเมนู" className="ml-auto grid size-11 place-items-center rounded-control text-ink hover:bg-raised lg:hidden">
          <X size={22} />
        </button>
      </div>
      <nav aria-label="เมนูจัดการระบบ" className="flex-1 overflow-y-auto">
        {groups.map((g, gi) => (
          <div key={g.label}>
            {/* Groups are split by a rule, not a heading (DESIGN.md 7); the heading stays for screen readers. */}
            {gi > 0 && <span aria-hidden className="mx-1 my-1.5 block h-px bg-line" />}
            <p className="sr-only">{g.label}</p>
            <ul className="flex flex-col gap-0.5">
              {g.items.map(({ href, label, icon: I }) => {
                const active = isActive(href);
                return (
                  <li key={href}>
                    <Link
                      href={href}
                      aria-current={active ? "page" : undefined}
                      title={rail ? label : undefined}
                      className={cn(row, active ? "bg-raised font-semibold text-ink" : "font-medium text-ink-2 hover:bg-raised hover:text-ink")}
                    >
                      <I size={20} weight={active ? "fill" : "regular"} aria-hidden className="shrink-0" />
                      <span className={cn("truncate", rail && "lg:sr-only")}>{label}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="mt-4 flex flex-col gap-0.5">
        <Link href="/home" title={rail ? "กลับไปหน้าผู้เล่น" : undefined} className={cn(row, "text-ink-2 hover:bg-raised hover:text-ink")}>
          <ArrowUUpLeft size={20} aria-hidden className="shrink-0" />
          <span className={cn("truncate", rail && "lg:sr-only")}>กลับไปหน้าผู้เล่น</span>
        </Link>
        <SignOutButton className={cn(row, "text-ink-2")} compact={rail} />
        <div className="hidden lg:block">
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? "ขยายแถบเมนู" : "ย่อแถบเมนู"}
            aria-expanded={!collapsed}
            title={collapsed ? "ขยายแถบเมนู" : "ย่อแถบเมนู"}
            className={cn(row, "text-ink-2 hover:bg-raised hover:text-ink")}
          >
            <CaretDoubleLeft size={20} aria-hidden className={cn("shrink-0 transition-transform duration-160", collapsed && "rotate-180")} />
            <span className={cn(rail && "sr-only")}>ย่อแถบ</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh lg:flex">
      {/* desktop rail / sidebar */}
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 self-start border-r border-line bg-surface transition-[width] duration-160 ease-snap lg:block", collapsed ? "w-18" : "w-62")}>
        {sidebar}
      </aside>
      {/* mobile drawer */}
      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="ปิดเมนู" tabIndex={-1} className="absolute inset-0 bg-scrim" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 w-75 max-w-[86vw] border-r border-line bg-surface" aria-label="เมนูจัดการระบบ">
            {sidebar}
          </aside>
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-paper px-4 md:px-10">
          <button type="button" onClick={() => setDrawer(true)} aria-label="เปิดเมนู" aria-expanded={drawer} className="grid size-11 shrink-0 place-items-center rounded-control border border-line text-ink lg:hidden">
            <List size={22} />
          </button>
          <span className="lg:hidden">
            <Wordmark href="/admin" textClassName="max-sm:sr-only" />
          </span>
          <span className="ml-auto" />
          <ThemeToggle />
          <span title={name} className="hidden max-w-56 items-center gap-2 text-label font-medium text-ink sm:flex">
            <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-control bg-raised font-semibold">
              {name.slice(0, 1).toUpperCase()}
            </span>
            <span className="truncate">{name}</span>
          </span>
        </header>
        <main id="main" className="w-full max-w-[75rem] flex-1 px-4 pt-7 pb-14 md:px-10">{children}</main>
      </div>
    </div>
  );
}

/** Standard admin page header: title left, actions right. */
export function AdminPageHeader({
  title, description, actions, back,
}: { title: string; description?: string; actions?: React.ReactNode; back?: { href: string; label: string } }) {
  return (
    <>
      {back && (
        <Link href={back.href} className="mb-1 flex min-h-10 w-fit max-w-full items-center gap-1.5 rounded-control text-label text-ink-2 transition-colors duration-120 hover:text-ink pointer-coarse:min-h-11">
          <ArrowLeft aria-hidden size={16} className="shrink-0" />
          <span className="truncate">{back.label}</span>
        </Link>
      )}
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold sm:text-4xl">{title}</h1>
          {description && <p className="mt-0.5 max-w-prose text-ink-2">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </>
  );
}
