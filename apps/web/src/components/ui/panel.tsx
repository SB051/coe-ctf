import { cn } from "@/lib/cn";

type PanelProps = {
  title?: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  /** Remove body padding (tables and row lists that run edge to edge). */
  flush?: boolean;
  className?: string;
  children: React.ReactNode;
};

/** The one surface level: never put a Panel inside a Panel; divide inside with border-line rules. */
export function Panel({ title, description, actions, flush, className, children }: PanelProps) {
  const head = Boolean(title || description || actions);
  return (
    <section className={cn("min-w-0 rounded-panel border border-line bg-surface", flush && "overflow-hidden", className)}>
      {head && (
        <header className={cn("flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6", flush && "border-b border-line pb-4")}>
          <div className="min-w-0">
            {title && <h2 className="text-lg font-semibold">{title}</h2>}
            {description && <p className="text-label text-ink-2">{description}</p>}
          </div>
          {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={flush ? undefined : cn("p-5 sm:p-6", head && "pt-4 sm:pt-4")}>{children}</div>
    </section>
  );
}
