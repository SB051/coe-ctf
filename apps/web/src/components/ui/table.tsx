import { cn } from "@/lib/cn";

export function Table({ className, children, caption }: { className?: string; children: React.ReactNode; caption?: string }) {
  return (
    // relative: sr-only (absolute) header text inside wide tables must not widen the page on phones
    <div className="relative overflow-x-auto">
      <table className={cn("w-full border-collapse text-sm", className)}>
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}
export const THead = ({ children }: { children: React.ReactNode }) => (
  <thead className="border-b border-line-strong text-left text-ink-2">{children}</thead>
);
export const TBody = ({ children }: { children: React.ReactNode }) => <tbody className="divide-y divide-line">{children}</tbody>;
export const Tr = ({ className, children }: { className?: string; children: React.ReactNode }) => (
  <tr className={cn("hover:bg-paper/60", className)}>{children}</tr>
);
export function Th({ numeric, className, children }: { numeric?: boolean; className?: string; children?: React.ReactNode }) {
  return <th scope="col" className={cn("px-4 py-2.5 font-medium whitespace-nowrap", numeric && "text-right", className)}>{children}</th>;
}
export function Td({ numeric, className, children }: { numeric?: boolean; className?: string; children?: React.ReactNode }) {
  return <td className={cn("px-4 py-3 align-middle", numeric && "text-right tabular-nums", className)}>{children}</td>;
}
