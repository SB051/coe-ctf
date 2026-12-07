"use client";
import { Moon, Sun } from "@phosphor-icons/react";
import { cn } from "@/lib/cn";

/** Flips light/dark, saves it in the `theme` cookie (read by the root layout on the server). */
export function ThemeToggle({ className, label }: { className?: string; label?: boolean }) {
  const toggle = () => {
    const root = document.documentElement;
    const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
    const next = dark ? "light" : "dark";
    root.dataset.theme = next;
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`;
  };
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label="สลับธีมสว่างหรือมืด"
      title="สลับธีมสว่างหรือมืด"
      className={cn(
        "flex h-11 min-w-11 shrink-0 items-center justify-center gap-2 rounded-control border border-line px-2.5 text-label font-medium text-ink transition-colors duration-120 hover:bg-raised",
        className,
      )}
    >
      {/* Icon follows the CSS theme, so it is right on the server render too. */}
      <Sun size={20} aria-hidden className="theme-dark-only" />
      <Moon size={20} aria-hidden className="theme-light-only" />
      {label && <span>สลับธีม</span>}
    </button>
  );
}
