"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { FormField, Input } from "@/components/ui/field";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { errorMessage } from "./lib";

/** Join an event with its code (POST; legacy sent it as GET ?code=). Without eventId the code alone finds the event (player home). */
export function JoinForm({ eventId, eventName }: { eventId?: string; eventName?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const { data, error } = eventId
      ? await api.events({ id: eventId }).join.post({ code }).then((r) => ({ ...r, data: r.data && { eventId } }))
      : await api.events["join-by-code"].post({ code });
    setBusy(false);
    if (error || !data) return setError(errorMessage(error));
    const id = data.eventId;
    toast(eventName ? `เข้าร่วม ${eventName} แล้ว` : "เข้าร่วมการแข่งขันแล้ว");
    router.push(`/events/${id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit}>
      <FormField id={`join-${eventId ?? "code"}`} label="รหัสเข้าร่วม" error={error ?? undefined}>
        <div className="flex gap-2">
          <Input
            value={code}
            onChange={(e) => {
              setCode(e.target.value);
              setError(null);
            }}
            required
            autoComplete="off"
            spellCheck={false}
            placeholder="รหัสจากผู้จัดงาน"
            className="min-w-0 flex-1 font-mono tracking-wider"
          />
          <Button type="submit" loading={busy}>เข้าร่วม</Button>
        </div>
      </FormField>
    </form>
  );
}
