import { initial } from "./utils";

/** Avatar square + name + muted second line (username or email). */
export function UserCell({ name, sub, children }: { name: string; sub?: string | null; children?: React.ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-control bg-raised text-sm font-semibold">{initial(name)}</span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-semibold">
          {name}
          {children}
        </span>
        {sub && <span className="block truncate text-sm text-ink-2">{sub}</span>}
      </span>
    </span>
  );
}
