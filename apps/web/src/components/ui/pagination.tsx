import { CaretLeft, CaretRight } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";
import { cn } from "@/lib/cn";

/** Link-based pagination: works without JS and keeps the page in the URL. */
export function Pagination({ page, pageCount, hrefFor }: { page: number; pageCount: number; hrefFor: (page: number) => string }) {
  if (pageCount <= 1) return null;
  const pages = Array.from(new Set([1, page - 1, page, page + 1, pageCount])).filter((p) => p >= 1 && p <= pageCount).sort((a, b) => a - b);
  const cell = "grid h-10 min-w-10 place-items-center rounded-control px-2 text-sm tabular-nums";
  return (
    <nav aria-label="เลขหน้า" className="flex items-center gap-1">
      <Edge href={page > 1 ? hrefFor(page - 1) : undefined} label="หน้าก่อนหน้า" className={cell}>
        <CaretLeft size={16} />
      </Edge>
      {pages.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && p - pages[i - 1]! > 1 && <span className="px-1 text-ink-2">…</span>}
          <Link href={hrefFor(p)} aria-current={p === page ? "page" : undefined} className={cn(cell, p === page ? "bg-accent-fill font-medium text-on-accent" : "text-ink hover:bg-raised")}>
            {p}
          </Link>
        </span>
      ))}
      <Edge href={page < pageCount ? hrefFor(page + 1) : undefined} label="หน้าถัดไป" className={cell}>
        <CaretRight size={16} />
      </Edge>
    </nav>
  );
}

function Edge({ href, label, className, children }: { href?: string; label: string; className: string; children: React.ReactNode }) {
  return href ? (
    <Link href={href} aria-label={label} className={cn(className, "text-ink hover:bg-raised")}>{children}</Link>
  ) : (
    <span aria-hidden className={cn(className, "text-ink-2/50")}>{children}</span>
  );
}
