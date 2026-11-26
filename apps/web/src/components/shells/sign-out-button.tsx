"use client";
import { SignOut } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { cn } from "@/lib/cn";

export function SignOutButton({ className, compact }: { className?: string; compact?: boolean }) {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        await authClient.signOut();
        router.replace("/login");
        router.refresh();
      }}
      className={cn("flex h-10 items-center gap-2 rounded-control px-3 text-sm text-chrome-ink-2 hover:bg-bezel-2 hover:text-chrome-ink disabled:opacity-60", className)}
    >
      <SignOut size={18} />
      <span className={compact ? "sr-only" : undefined}>ออกจากระบบ</span>
    </button>
  );
}
