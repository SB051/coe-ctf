import { Tray } from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { createElement } from "react";

/** Icon tile + title + one sentence + one action. Say what happened and what to do next. */
export function EmptyState({ title, description, action, icon = Tray }: { title: string; description?: string; action?: React.ReactNode; icon?: Icon }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      <span aria-hidden className="grid size-16 place-items-center rounded-panel bg-raised text-ink-2">
        {createElement(icon, { size: 32 })}
      </span>
      <h3 className="mt-2 text-lg font-semibold">{title}</h3>
      {description && <p className="max-w-[360px] text-ink-2">{description}</p>}
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
