import Link from "next/link";

/** Text wordmark + a rising-edge glyph. No university logos (not ours to use). */
export function Wordmark({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 rounded-control font-display text-lg font-bold tracking-tight text-chrome-ink">
      <svg viewBox="0 0 22 16" aria-hidden className="h-4 w-5.5 text-signal">
        <path d="M0 14 H6 V2 H14 V14 H22" fill="none" stroke="currentColor" strokeWidth="2.5" />
      </svg>
      CoE CTF
    </Link>
  );
}
