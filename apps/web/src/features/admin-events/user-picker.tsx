"use client";
import { MagnifyingGlass, Plus } from "@phosphor-icons/react";
import { useEffect, useState } from "react";
import { FormField, Input } from "@/components/ui";
import { api } from "@/lib/api";
import { UserCell } from "./user-cell";
import { userLabel, type UserOption } from "./utils";

/** Search active users by name / username / email and pick one. */
export function UserPicker({ label, onPick, exclude = [] }: { label: string; onPick: (u: UserOption) => void; exclude?: string[] }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<UserOption[]>([]);

  useEffect(() => {
    const term = q.trim();
    if (!term) return;
    const t = setTimeout(() => {
      void api.admin.events.users.get({ query: { q: term } }).then(({ data }) => setResults(data ?? []));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const shown = q.trim() ? results.filter((u) => !exclude.includes(u.id)) : [];
  return (
    <div className="flex flex-col gap-2">
      <FormField label={label} hint="พิมพ์ชื่อ ชื่อผู้ใช้ หรืออีเมล แล้วเลือกจากรายการ">
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" icon={<MagnifyingGlass />} />
      </FormField>
      {q.trim() && (
        <ul className="divide-y divide-line rounded-control border border-line">
          {shown.length === 0 && <li className="px-3.5 py-3 text-sm text-ink-2">ไม่พบผู้ใช้ ลองคำค้นอื่น</li>}
          {shown.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(u);
                  setQ("");
                }}
                className="flex min-h-11 w-full items-center gap-3 px-3.5 py-2 text-left transition-colors duration-120 hover:bg-raised"
              >
                <span className="min-w-0 flex-1">
                  <UserCell name={userLabel(u)} sub={u.username ?? u.email} />
                </span>
                <Plus size={18} aria-hidden className="shrink-0 text-ink-2" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
