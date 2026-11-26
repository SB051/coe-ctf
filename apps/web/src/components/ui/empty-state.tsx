import { Trace } from "./trace";

/** Flat-line trace + one sentence + one action. Say what to do next, not how empty it is. */
export function EmptyState({ title, description, action }: { title: string; description?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-4 py-10 text-center">
      <Trace points={[[0, 0], [1, 0]]} className="mb-4 h-6 w-28 text-line-strong" />
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-sm text-ink-2">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
