import {
  Binoculars, Bug, Cpu, FolderSimple, Globe, ImageSquare, Key, MagnifyingGlass, PuzzlePiece, ShareNetwork, Wrench,
} from "@phosphor-icons/react/dist/ssr";
import type { Icon } from "@phosphor-icons/react";
import { createElement } from "react";
import { cn } from "@/lib/cn";

// Categories are told apart by icon + name, never by colour (DESIGN.md 3.1).
const rules: Array<[RegExp, Icon]> = [
  [/web|เว็บ/i, Globe],
  [/crypto|รหัส/i, Key],
  [/pwn|binary|exploit/i, Bug],
  [/rev/i, Wrench],
  [/forensic|นิติ/i, MagnifyingGlass],
  [/net|เครือข่าย/i, ShareNetwork],
  [/osint/i, Binoculars],
  [/stego|ภาพ/i, ImageSquare],
  [/hardware|iot|embedded|ฮาร์ดแวร์/i, Cpu],
  [/misc|เบ็ดเตล็ด/i, PuzzlePiece],
];

export const categoryIcon = (name: string): Icon => rules.find(([re]) => re.test(name))?.[1] ?? FolderSimple;

export function CategoryLabel({ name, size = 16, className }: { name: string; size?: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5", className)}>
      {createElement(categoryIcon(name), { size, "aria-hidden": true, className: "shrink-0" })}
      {name}
    </span>
  );
}
