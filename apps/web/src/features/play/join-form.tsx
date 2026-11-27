"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { errorMessage } from "./lib";

/** Join an event with its code (POST; legacy sent it as GET ?code=). */
export function JoinForm({ eventId, eventName }: { eventId: string; eventName: string }) {
  const router = useRouter();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { error } = await api.events({ id: eventId }).join.post({ code });
    setBusy(false);
    if (error) return setError(errorMessage(error));
    toast(`เข้าร่วม ${eventName} แล้ว`);
    router.push(`/events/${eventId}`);
    router.refresh();
  }

  const errId = `join-${eventId}-error`;
  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-1.5">
      <label htmlFor={`join-${eventId}`} className="text-sm font-medium">รหัสเข้าร่วม</label>
      <div className="flex gap-2">
        <Input
          id={`join-${eventId}`}
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            setError(null);
          }}
          required
          autoComplete="off"
          spellCheck={false}
          placeholder="รหัสจากผู้จัดงาน"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errId : undefined}
          className="font-mono sm:max-w-56"
        />
        <Button type="submit" loading={busy}>เข้าร่วม</Button>
      </div>
      {error && <p id={errId} className="text-sm text-danger">{error}</p>}
    </form>
  );
}
