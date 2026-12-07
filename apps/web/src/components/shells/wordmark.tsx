import { Flag } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { cn } from "@/lib/cn";

/** Blue mark + text wordmark. No university logos (not ours to use). `textClassName` lets the admin rail hide the text. */
export function Wordmark({ href = "/", textClassName }: { href?: string; textClassName?: string }) {
  return (
    <Link href={href} className="flex h-11 shrink-0 items-center gap-2.5 rounded-control text-ink">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-lg bg-accent-fill text-on-accent">
        <Flag size={18} weight="fill" />
      </span>
      <span className={cn("font-display text-xl font-bold whitespace-nowrap", textClassName)}>CoE CTF</span>
    </Link>
  );
}
