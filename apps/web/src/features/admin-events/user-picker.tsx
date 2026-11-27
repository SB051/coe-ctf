"use client";
import { useEffect, useState } from "react";
import { FormField, Input } from "@/components/ui";
import { api } from "@/lib/api";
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
        <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      </FormField>
      {q.trim() && (
        <ul className="divide-y divide-line rounded-control border border-line">
          {shown.length === 0 && <li className="px-3 py-3 text-sm text-ink-2">ไม่พบผู้ใช้ ลองคำค้นอื่น</li>}
          {shown.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                onClick={() => {
                  onPick(u);
                  setQ("");
                }}
                className="flex min-h-11 w-full flex-wrap items-center justify-between gap-x-3 px-3 py-2 text-left text-sm hover:bg-raised"
              >
                <span className="font-medium">{userLabel(u)}</span>
                <span className="text-xs text-ink-2">{u.username ?? u.email}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
