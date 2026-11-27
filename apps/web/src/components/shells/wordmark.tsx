import { Flag } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";

/** Text wordmark with a capture-the-flag glyph. No university logos (not ours to use). */
export function Wordmark({ href = "/" }: { href?: string }) {
  return (
    <Link href={href} className="flex items-center gap-2 rounded-control font-display text-lg font-bold text-ink">
      <Flag size={20} weight="fill" aria-hidden className="text-accent" />
      CoE CTF
    </Link>
  );
}
