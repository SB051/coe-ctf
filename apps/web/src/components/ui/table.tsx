import { cn } from "@/lib/cn";

/** Borderless: put it in a `<Panel flush>`, which supplies the surface, border and 16px radius. */
export function Table({ className, children, caption }: { className?: string; children: React.ReactNode; caption?: string }) {
  return (
    // relative: sr-only (absolute) header text inside wide tables must not widen the page on phones
    <div className="relative overflow-x-auto">
      <table className={cn("w-full border-collapse text-base", className)}>
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}
export const THead = ({ children }: { children: React.ReactNode }) => <thead className="text-left text-label text-ink-2">{children}</thead>;
export const TBody = ({ children }: { children: React.ReactNode }) => <tbody className="[&>tr]:border-t [&>tr]:border-line">{children}</tbody>;
/** Own-team / current-user row: pass `className="bg-selected"`. */
export const Tr = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <tr className={cn("transition-colors duration-120 hover:bg-raised", className)}>{children}</tr>
);
export function Th({ numeric, className, children }: { numeric?: boolean; className?: string; children?: React.ReactNode }) {
  return <th scope="col" className={cn("h-12 px-4 font-medium whitespace-nowrap", numeric && "text-right", className)}>{children}</th>;
}
export function Td({ numeric, className, children }: { numeric?: boolean; className?: string; children?: React.ReactNode }) {
  return <td className={cn("h-14 px-4 py-2 align-middle", numeric && "text-right tabular-nums", className)}>{children}</td>;
}
