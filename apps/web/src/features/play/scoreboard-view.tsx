"use client";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Panel } from "@/components/ui/panel";
import { Table, TBody, Td, Th, THead, Tr } from "@/components/ui/table";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { Countdown } from "./countdown";
import { usePolling } from "./hooks";
import { eventStatus, typeLabel } from "./lib";
import type { ScoreboardData, Standing } from "./types";

const POLL_MS = 20_000;
const timeFmt = new Intl.DateTimeFormat("th-TH", { timeStyle: "medium", timeZone: "Asia/Bangkok" });

/** Live scoreboard (polling). Same ranking function on the API for player and public views. */
export function ScoreboardView({ initial, source, meId }: { initial: ScoreboardData; source: "player" | "public"; meId?: string }) {
  const id = initial.event.id;
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [data] = usePolling(
    initial,
    async () => {
      const res = source === "public" ? await api.public.events({ id }).scoreboard.get() : await api.events({ id }).scoreboard.get();
      if (res.data) setUpdatedAt(new Date());
      return res.data as ScoreboardData | null;
    },
    POLL_MS,
  );
  const e = data.event;
  const s = eventStatus(e.phase);
  const myTeam = data.individuals.find((r) => r.id === meId)?.teamId;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-xl font-semibold sm:text-2xl">
            <span className="inline-block">ตารางคะแนน</span> <span className="inline-block">{e.name}</span>
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink-2">
            <Badge tone={s.tone}>{s.label}</Badge>
            <Badge>{typeLabel[e.type]}</Badge>
            <span>อัปเดตอัตโนมัติทุก 20 วินาที{updatedAt ? ` ล่าสุด ${timeFmt.format(updatedAt)}` : ""}</span>
          </div>
        </div>
        <div className="text-right">
          <p className="text-sm text-ink-2">เวลาที่เหลือ</p>
          <p className="font-display text-2xl font-semibold tabular-nums">
            <Countdown startedAt={e.startedAt} endedAt={e.endedAt} />
          </p>
        </div>
      </div>

      {e.type === "team" && <RankTable title="อันดับทีม" nameLabel="ทีม" meLabel="ทีมคุณ" rows={data.teams} highlight={myTeam ?? undefined} empty="ยังไม่มีทีมในการแข่งขันนี้" />}
      <RankTable
        title={e.type === "team" ? "อันดับรายบุคคล" : "อันดับ"}
        nameLabel="ชื่อ"
        meLabel="คุณ"
        rows={data.individuals}
        showTeam={e.type === "team"}
        highlight={meId}
        empty="ยังไม่มีผู้เข้าแข่งขัน"
      />
    </div>
  );
}

type RankTableProps = { title: string; nameLabel: string; meLabel: string; rows: Standing[]; showTeam?: boolean; highlight?: string; empty: string };

function RankTable({ title, nameLabel, meLabel, rows, showTeam, highlight, empty }: RankTableProps) {
  return (
    <Panel title={title} flush>
      {rows.length === 0 ? (
        <EmptyState title={empty} />
      ) : (
        <Table caption={title}>
          <THead>
            <tr>
              <Th numeric className="w-16">อันดับ</Th>
              <Th>{nameLabel}</Th>
              {showTeam && <Th>ทีม</Th>}
              <Th numeric>คะแนน</Th>
            </tr>
          </THead>
          <TBody>
            {rows.map((r) => (
              <Tr key={r.id} className={cn(r.id === highlight && "bg-accent/10 shadow-[inset_3px_0_0_var(--color-accent)] hover:bg-accent/15")}>
                <Td numeric className={cn("font-display text-lg font-semibold", r.rank > 3 && "text-ink-2")}>{r.rank}</Td>
                <Td className="font-medium">
                  {r.name}
                  {r.id === highlight && <span className="ml-2 text-xs font-normal text-ink-2">({meLabel})</span>}
                </Td>
                {showTeam && <Td className="text-ink-2">{r.teamName}</Td>}
                <Td numeric className="font-display text-lg font-semibold">{formatNumber(r.score)}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </Panel>
  );
}
