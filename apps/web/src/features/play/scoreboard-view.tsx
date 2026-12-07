"use client";
import { Drop, ProjectorScreen, Timer } from "@phosphor-icons/react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { CategoryLabel } from "@/components/ui/category";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { Stat } from "@/components/ui/stat";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { Countdown } from "./countdown";
import { usePolling } from "./hooks";
import { eventStatus, typeLabel } from "./lib";
import type { PublicScoreboardData, ScoreboardData, Standing } from "./types";

const POLL_MS = 20_000;
const timeFmt = new Intl.DateTimeFormat("th-TH", { timeStyle: "medium", timeZone: "Asia/Bangkok" });
// shortcut: time of day only (as in the design); multi-day events lose the date, add it if that confuses.
const hmFmt = new Intl.DateTimeFormat("th-TH", { timeStyle: "short", timeZone: "Asia/Bangkok" });
const hm = (d: Date | string | null) => (d ? hmFmt.format(new Date(d)) : "-");

/** Live scoreboard (polling). Same ranking function on the API for player and public views. Public = projector layout. */
export function ScoreboardView({ initial, source, meId }: { initial: ScoreboardData | PublicScoreboardData; source: "player" | "public"; meId?: string }) {
  const id = initial.event.id;
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [data] = usePolling(
    initial,
    async () => {
      const res = source === "public" ? await api.public.events({ id }).scoreboard.get() : await api.events({ id }).scoreboard.get();
      if (res.data) setUpdatedAt(new Date());
      return res.data as ScoreboardData | PublicScoreboardData | null;
    },
    POLL_MS,
  );
  const e = data.event;
  const s = eventStatus(e.phase);
  const team = e.type === "team";
  const me = data.individuals.find((r) => r.id === meId);
  const myTeam = me?.teamId ?? undefined;
  const mine = team ? data.teams.find((t) => t.id === myTeam) : me;
  const updated = `อัปเดตอัตโนมัติทุก 20 วินาที${updatedAt ? ` ล่าสุด ${timeFmt.format(updatedAt)}` : ""}`;
  const meta = (
    <div className="mt-1 flex flex-wrap items-center gap-2 text-ink-2">
      <Badge tone={s.tone}>{s.label}</Badge>
      <Badge>{typeLabel[e.type]}</Badge>
      <span className="text-sm">{updated}</span>
    </div>
  );
  const individuals = (
    <RankTable
      title={team ? "อันดับรายบุคคล" : "อันดับ"}
      nameLabel="ชื่อ"
      meLabel="คุณ"
      rows={data.individuals}
      showTeam={team}
      highlight={meId}
      empty="ยังไม่มีผู้เข้าแข่งขัน"
    />
  );

  if (source === "public") {
    const main = team ? data.teams : data.individuals;
    const firstBloods = "firstBloods" in data ? data.firstBloods : [];
    return (
      <div className="flex flex-col gap-7">
        <div className="flex flex-wrap items-center gap-x-7 gap-y-4">
          <div className="min-w-0 flex-[1_1_20rem]">
            <h1 className="font-display text-3xl font-bold sm:text-4xl">ตารางคะแนน</h1>
            <p className="text-lg text-ink-2 xl:text-xl">{e.name}</p>
            {meta}
          </div>
          <div className="flex min-h-18 flex-wrap items-center gap-x-3.5 gap-y-1 rounded-panel bg-accent-fill px-6 py-3 text-on-accent">
            <Timer size={28} aria-hidden />
            <span className="text-lg xl:text-xl">เหลือเวลา</span>
            <span role="timer" className="font-display text-3xl leading-none font-bold whitespace-nowrap tabular-nums sm:text-4xl xl:text-5xl">
              <Countdown startedAt={e.startedAt} endedAt={e.endedAt} />
            </span>
          </div>
        </div>

        {main.length === 0 ? (
          <Panel>
            <EmptyState title={team ? "ยังไม่มีทีมในการแข่งขันนี้" : "ยังไม่มีผู้เข้าแข่งขัน"} />
          </Panel>
        ) : (
          <>
            <ol aria-label="สามอันดับแรก" className="grid gap-4 md:grid-cols-3 xl:gap-6">
              {main.slice(0, 3).map((r) => {
                const one = r.rank === 1;
                return (
                  <li
                    key={r.id}
                    className={cn(
                      "flex min-h-40 flex-col justify-between gap-4 rounded-panel border px-6 py-5 xl:min-h-54 xl:px-8 xl:py-6",
                      one ? "border-accent-fill bg-accent-fill text-on-accent" : "border-line bg-surface",
                    )}
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <span className="font-display text-5xl leading-none font-bold tabular-nums xl:text-6xl">{r.rank}</span>
                      <span className="min-w-0 text-2xl leading-tight font-semibold break-words xl:text-3xl">{r.name}</span>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-3">
                      <span className="font-display text-4xl leading-none font-bold tabular-nums xl:text-5xl">{formatNumber(r.score)}</span>
                      <span className={cn("text-lg xl:text-xl", one ? "text-on-accent-2" : "text-ink-2")}>คะแนน</span>
                      <span className={cn("ml-auto text-lg tabular-nums xl:text-xl", one ? "text-on-accent-2" : "text-ink-2")}>
                        แก้แล้ว {formatNumber(r.solvedCount)} โจทย์
                      </span>
                    </div>
                  </li>
                );
              })}
            </ol>
            <div className={cn("grid items-start gap-6 xl:gap-8", main.length > 3 && "xl:grid-cols-[minmax(0,1fr)_35rem]")}>
            {main.length > 3 && (
              <Panel flush>
                <Table caption={team ? "อันดับทีม" : "อันดับ"}>
                  <THead>
                    <tr className="xl:text-xl">
                      <Th numeric className="w-24 xl:w-32">อันดับ</Th>
                      <Th>{team ? "ทีม" : "ชื่อ"}</Th>
                      <Th numeric className="w-32 max-sm:hidden xl:w-40">แก้แล้ว</Th>
                      <Th numeric className="w-40 xl:w-56">คะแนน</Th>
                    </tr>
                  </THead>
                  <TBody>
                    {main.slice(3).map((r) => (
                      <Tr key={r.id}>
                        <Td numeric className="font-display text-2xl font-bold text-ink-2 xl:text-3xl">{r.rank}</Td>
                        <Td className="text-lg font-medium xl:text-3xl">{r.name}</Td>
                        <Td numeric className="text-lg max-sm:hidden xl:text-2xl">{formatNumber(r.solvedCount)}</Td>
                        <Td numeric className="font-display text-2xl font-bold xl:text-4xl">{formatNumber(r.score)}</Td>
                      </Tr>
                    ))}
                  </TBody>
                </Table>
              </Panel>
            )}
            <section aria-labelledby="fb-title" className="rounded-panel bg-surface px-6 py-5 xl:px-7 xl:py-6">
              <h2 id="fb-title" className="mb-2 flex items-center gap-2.5 text-xl font-semibold xl:text-2xl">
                <Drop size={26} weight="fill" aria-hidden className="text-accent" />first blood ล่าสุด
              </h2>
              {firstBloods.length === 0 ? (
                <p className="border-t border-line py-3.5 text-lg text-ink-2">ยังไม่มีใครได้ first blood</p>
              ) : (
                <ul>
                  {firstBloods.map((f) => (
                    <li key={`${f.challengeName}-${String(f.at)}`} className="flex items-center gap-4 border-t border-line py-3.5">
                      <div className="min-w-0 flex-1">
                        <p className="text-lg font-semibold break-words xl:text-[1.375rem]">{f.challengeName}</p>
                        <p className="text-ink-2 xl:text-lg">
                          {f.holderName}
                          {f.category && <> · <CategoryLabel name={f.category} /></>}
                        </p>
                      </div>
                      <span className="text-ink-2 tabular-nums xl:text-xl">{hm(f.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            </div>
          </>
        )}
        {team && individuals}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-3xl font-bold sm:text-4xl">ตารางคะแนน</h1>
          <p className="text-ink-2">{e.name}</p>
          {meta}
        </div>
        {e.phase.published && (
          <ButtonLink href={`/scoreboard/${id}`} variant="secondary" className="max-lg:hidden">
            <ProjectorScreen size={18} aria-hidden />โหมดโปรเจกเตอร์
          </ButtonLink>
        )}
      </div>

      <dl className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,13.75rem),1fr))] gap-3">
        <Stat label="เหลือเวลา">
          <span role="timer"><Countdown startedAt={e.startedAt} endedAt={e.endedAt} /></span>
        </Stat>
        {mine && (
          <Stat label={team ? "ทีมของคุณ" : "อันดับของคุณ"}>
            {mine.rank} <span className="font-sans text-lg font-normal text-ink-2">· {formatNumber(mine.score)} คะแนน</span>
          </Stat>
        )}
        <Stat label={team ? "ทีมทั้งหมด" : "ผู้เข้าแข่งขัน"}>{formatNumber(team ? data.teams.length : data.individuals.length)}</Stat>
      </dl>

      {team && <RankTable title="อันดับทีม" nameLabel="ทีม" meLabel="ทีมของคุณ" rows={data.teams} highlight={myTeam} empty="ยังไม่มีทีมในการแข่งขันนี้" />}
      {individuals}
    </div>
  );
}

type RankTableProps = { title: string; nameLabel: string; meLabel: string; rows: Standing[]; showTeam?: boolean; highlight?: string; empty: string };

function RankTable({ title, nameLabel, meLabel, rows, showTeam, highlight, empty }: RankTableProps) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-xl font-semibold">{title}</h2>
      <Panel flush>
        {rows.length === 0 ? (
          <EmptyState title={empty} />
        ) : (
          <Table caption={title}>
            <THead>
              <tr>
                <Th className="w-20 sm:w-24">อันดับ</Th>
                <Th>{nameLabel}</Th>
                {showTeam && <Th className="max-sm:hidden">ทีม</Th>}
                <Th numeric className="max-sm:hidden">แก้แล้ว</Th>
                <Th numeric>คะแนน</Th>
                <Th numeric className="max-sm:hidden">แก้ล่าสุด</Th>
              </tr>
            </THead>
            <TBody>
              {rows.map((r) => (
                <Tr key={r.id} className={cn(r.id === highlight && "bg-selected")}>
                  <Td>
                    <span
                      className={cn(
                        "inline-grid size-8 place-items-center rounded-lg font-display text-lg font-bold tabular-nums",
                        r.rank <= 3 ? "bg-accent-fill text-on-accent" : "text-ink-2",
                      )}
                    >
                      {r.rank}
                    </span>
                  </Td>
                  <Td className="text-md font-semibold">
                    <span className="inline-flex flex-wrap items-center gap-2.5">
                      {r.name}
                      {r.id === highlight && <Badge tone="strong">{meLabel}</Badge>}
                    </span>
                  </Td>
                  {showTeam && <Td className="text-ink-2 max-sm:hidden">{r.teamName}</Td>}
                  <Td numeric className="max-sm:hidden">{formatNumber(r.solvedCount)}</Td>
                  <Td numeric className="font-display text-xl font-bold">{formatNumber(r.score)}</Td>
                  <Td numeric className="text-label text-ink-2 max-sm:hidden">{hm(r.lastSolvedAt)}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        )}
      </Panel>
    </section>
  );
}
