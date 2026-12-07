"use client";
import { UsersThree } from "@phosphor-icons/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { FormField, Input } from "@/components/ui/field";
import { Note } from "@/components/ui/note";
import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/cn";
import { api } from "@/lib/api";
import { errorMessage } from "./lib";
import type { EventDetail } from "./types";

type Team = EventDetail["teams"][number];
type Pending = { kind: "create" } | { kind: "rename"; team: Team } | { kind: "join"; team: Team } | { kind: "leave"; team: Team } | null;

/** Team lobby (legacy "joiner"): create / join / leave / rename while registration is open. */
export function TeamLobby({ event, canChange }: { event: EventDetail; canChange: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, setPending] = useState<Pending>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const inTeam = event.myTeamId !== null;
  const byId = api.events({ id: event.id });

  const open = (p: NonNullable<Pending>) => {
    setPending(p);
    setError(null);
    setName(p.kind === "rename" ? p.team.name : "");
  };

  async function confirm() {
    if (!pending) return;
    setBusy(true);
    const res =
      pending.kind === "create"
        ? await byId.teams.post({ name })
        : pending.kind === "rename"
          ? await byId.teams({ teamId: pending.team.id }).put({ name })
          : pending.kind === "join"
            ? await byId.teams({ teamId: pending.team.id }).join.post()
            : await byId.teams({ teamId: pending.team.id }).leave.post();
    setBusy(false);
    if (res.error) return setError(errorMessage(res.error));
    toast({ create: "สร้างทีมแล้ว", rename: "บันทึกชื่อทีมแล้ว", join: "เข้าร่วมทีมแล้ว", leave: "ออกจากทีมแล้ว" }[pending.kind]);
    setPending(null);
    router.refresh();
  }

  const withName = pending?.kind === "create" || pending?.kind === "rename";
  const title = { create: "สร้างทีม", rename: "แก้ไขชื่อทีม", join: "ยืนยันการเข้าทีม", leave: "ยืนยันการออกจากทีม" };
  const verb = { create: "สร้างทีม", rename: "บันทึก", join: "เข้าทีม", leave: "ออกจากทีม" };

  return (
    <>
      {canChange && !inTeam && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
          <p className="text-label text-ink-2">สร้างทีมใหม่ หรือเลือกเข้าร่วมทีมที่ยังไม่เต็ม ทีมละไม่เกิน {event.teamSizeLimit} คน</p>
          <Button size="sm" onClick={() => open({ kind: "create" })}>สร้างทีม</Button>
        </div>
      )}
      {event.teams.length === 0 ? (
        <EmptyState icon={UsersThree} title="ยังไม่มีทีม" description={canChange ? "เป็นทีมแรกของการแข่งขันนี้ กดสร้างทีมด้านบน" : "ช่วงจัดทีมปิดแล้ว"} />
      ) : (
        <ul className="divide-y divide-line">
          {event.teams.map((t) => {
            const mine = t.id === event.myTeamId;
            const full = t.members.length >= event.teamSizeLimit;
            return (
              <li key={t.id} className={cn("flex min-h-15 flex-wrap items-center gap-3 px-5 py-3 sm:px-6", mine && "bg-selected")}>
                <div className="min-w-0 flex-1 basis-60">
                  <p className="flex flex-wrap items-center gap-2 text-md font-semibold">
                    {t.name}
                    {mine && <Badge tone="strong">ทีมของคุณ</Badge>}
                    <span className="text-label font-normal text-ink-2 tabular-nums">{t.members.length}/{event.teamSizeLimit} คน</span>
                  </p>
                  <p className="text-label text-ink-2">{t.members.map((m) => m.name).join(", ")}</p>
                </div>
                {canChange && mine && (
                  <div className="flex gap-2">
                    <Button size="sm" variant="secondary" onClick={() => open({ kind: "rename", team: t })}>แก้ไขชื่อทีม</Button>
                    <Button size="sm" variant="ghost" onClick={() => open({ kind: "leave", team: t })}>ออกจากทีม</Button>
                  </div>
                )}
                {canChange && !inTeam && (
                  <Button size="sm" variant="secondary" disabled={full} onClick={() => open({ kind: "join", team: t })}>
                    {full ? "ทีมเต็ม" : "เข้าร่วมทีม"}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <Dialog
        open={pending !== null}
        onClose={() => setPending(null)}
        role={pending?.kind === "leave" ? "alertdialog" : "dialog"}
        title={pending ? title[pending.kind] : ""}
        description={
          pending?.kind === "join"
            ? `เข้าร่วมทีม ${pending.team.name} เปลี่ยนทีมได้จนกว่าการแข่งขันจะเริ่ม`
            : pending?.kind === "leave"
              ? pending.team.members.length === 1
                ? `คุณเป็นสมาชิกคนสุดท้าย ทีม ${pending.team.name} จะถูกลบเมื่อออก`
                : `ออกจากทีม ${pending.team.name}`
              : undefined
        }
        actions={
          <>
            <Button variant="secondary" onClick={() => setPending(null)}>ยกเลิก</Button>
            <Button
              variant={pending?.kind === "leave" ? "danger" : "primary"}
              loading={busy}
              onClick={confirm}
              disabled={withName && name.trim() === ""}
            >
              {pending ? verb[pending.kind] : ""}
            </Button>
          </>
        }
      >
        {withName ? (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            <FormField label="ชื่อทีม" required error={error ?? undefined}>
              <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={255} autoFocus />
            </FormField>
          </form>
        ) : (
          error && <Note tone="fault" role="alert">{error}</Note>
        )}
      </Dialog>
    </>
  );
}
