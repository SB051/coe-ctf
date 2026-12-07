import Link from "next/link";
import { cn } from "@/lib/cn";

type Variant = "primary" | "secondary" | "ghost" | "danger";
type Size = "sm" | "md" | "icon";

const base =
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-control border font-semibold whitespace-nowrap select-none " +
  "transition-colors duration-120 ease-snap " +
  "disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50";

const variants: Record<Variant, string> = {
  primary: "border-accent-fill bg-accent-fill text-on-accent hover:border-accent-hover hover:bg-accent-hover",
  secondary: "border-line-strong text-ink hover:bg-raised",
  ghost: "border-transparent text-ink hover:bg-raised",
  // Destructive confirm only (DESIGN.md 6).
  danger: "border-danger-fill bg-danger-fill text-white hover:border-danger-hover hover:bg-danger-hover",
};
const sizes: Record<Size, string> = {
  sm: "h-10 px-3.5 text-label",
  md: "h-11 px-[18px] text-base",
  // Square icon-only control: 40px, 44px on touch. Give it aria-label and title.
  icon: "size-10 p-0 pointer-coarse:size-11",
};

export function buttonClass(variant: Variant = "primary", size: Size = "md", className?: string) {
  return cn(base, variants[variant], sizes[size], className);
}

/** Icon-only row action (edit, delete, download) for <Link>, <a> or <button>. */
export const iconAction = buttonClass("ghost", "icon");

/** Pill toggle / filter / tab: selected is inverted (ink fill), not blue (DESIGN.md 6). 40px, 44px on phones. */
export function pillClass(selected: boolean, className?: string) {
  return cn(
    "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-full border px-4 text-label font-medium whitespace-nowrap transition-colors duration-120 ease-snap max-sm:h-11",
    selected ? "border-ink bg-ink text-paper" : "border-line text-ink-2 hover:bg-raised hover:text-ink",
    className,
  );
}

type Common = { variant?: Variant; size?: Size; loading?: boolean; className?: string; children: React.ReactNode };

export function Button({
  variant,
  size,
  loading,
  className,
  children,
  disabled,
  type = "button",
  ...rest
}: Common & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function ButtonLink({ variant, size, className, children, href, ...rest }: Common & React.ComponentProps<typeof Link>) {
  return (
    <Link href={href} className={buttonClass(variant, size, className)} {...rest}>
      {children}
    </Link>
  );
}

function Spinner() {
  return <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" />;
}
