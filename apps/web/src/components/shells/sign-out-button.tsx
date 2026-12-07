"use client";
import { SignOut } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/cn";

/** `compact` = 44px icon-only. `className` replaces the default size/colour (cn() does not merge conflicts). */
export function SignOutButton({ className, compact }: { className?: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={busy}
      title={compact ? "ออกจากระบบ" : undefined}
      onClick={async () => {
        setBusy(true);
        await authClient.signOut();
        router.replace("/login");
        router.refresh();
      }}
      className={cn(
        "flex shrink-0 items-center gap-3 rounded-control transition-colors duration-120 hover:bg-raised hover:text-ink disabled:opacity-50",
        className ?? (compact ? "size-11 justify-center text-ink-2" : "h-11 px-3 text-base text-ink-2"),
      )}
    >
      <SignOut size={20} aria-hidden className="shrink-0" />
      <span className={compact ? "sr-only" : undefined}>ออกจากระบบ</span>
    </button>
  );
}
