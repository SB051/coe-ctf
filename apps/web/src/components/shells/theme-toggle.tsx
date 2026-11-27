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
      className={cn("flex h-10 min-w-10 items-center justify-center gap-2 rounded-control px-2.5 text-sm text-ink-2 hover:bg-raised hover:text-ink", className)}
    >
      {/* Icon follows the CSS theme, so it is right on the server render too. */}
      <Sun size={18} aria-hidden className="theme-dark-only" />
      <Moon size={18} aria-hidden className="theme-light-only" />
      {label && <span>สลับธีม</span>}
    </button>
  );
}
