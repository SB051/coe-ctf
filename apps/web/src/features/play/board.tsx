"use client";
import { CaretRight, CheckCircle, DownloadSimple, Drop, Flag, LinkSimple, Lightbulb, ListNumbers, MagnifyingGlass, Timer } from "@phosphor-icons/react";
import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { CategoryLabel } from "@/components/ui/category";
import { Note } from "@/components/ui/note";
import { Button, ButtonLink, pillClass } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/field";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatDateTime, formatNumber } from "@/lib/format";
import { usePolling } from "./hooks";
import { byCategory, errorMessage, fileSize, levelLabel, levelTone, signed } from "./lib";
import { Countdown } from "./countdown";
import type { BoardChallenge, BoardData } from "./types";

type Filter = "all" | "open" | "done";

export function Board({ initial }: { initial: BoardData }) {
  const id = initial.event.id;
  const [data, reload] = usePolling(initial, async () => (await api.events({ id }).board.get()).data, 30_000);
  const [openId, setOpenId] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const open = data.challenges.find((c) => c.id === openId) ?? null;
  const groups = byCategory(data.categories, data.challenges);
  const solved = data.challenges.filter((c) => c.solved).length;
  const total = data.challenges.length;
  const needle = q.trim().toLowerCase();
  const shown = (c: BoardChallenge) =>
    (filter === "all" || (filter === "done") === c.solved) && (!needle || c.name.toLowerCase().includes(needle));
  const visible = groups.map((g) => ({ ...g, shown: g.items.filter(shown) })).filter((g) => g.shown.length > 0);
  const who = data.event.type === "team" ? "ทีม" : "คน";
  const standing = data.team ?? data.me;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3 border-b border-line pb-4">
        <div className="min-w-0 flex-[1_1_220px]">
          <Link href={`/events/${id}`} className="inline-flex items-center gap-1 text-md font-semibold hover:underline">
            {data.event.name}
            <CaretRight size={16} aria-hidden />
          </Link>
          <p className="text-sm text-ink-2">
            {data.team && `ทีม ${data.team.name} · `}จบ {formatDateTime(data.event.endedAt)}
          </p>
        </div>
        <div className="flex h-12 items-center gap-2.5 rounded-xl bg-accent-fill px-4 text-on-accent">
          <Timer size={20} aria-hidden />
          <span className="text-sm">เหลือเวลา</span>
          <span role="timer" className="font-display text-2xl font-bold whitespace-nowrap tabular-nums">
            <Countdown startedAt={data.event.startedAt} endedAt={data.event.endedAt} />
          </span>
        </div>
        <dl className="flex min-h-12 flex-wrap items-center gap-x-4 rounded-xl bg-surface px-4">
          <Stat label={data.team ? "อันดับทีม" : "อันดับ"}>
            {standing ? <>{standing.rank}<span className="text-sm font-normal text-ink-2">/{standing.of}</span></> : "-"}
          </Stat>
          <Stat label={data.team ? "คะแนนทีม" : "คะแนน"}>{standing ? formatNumber(standing.score) : "-"}</Stat>
          {data.team && (
            <Stat label="ของฉัน">
              {data.me ? <>{formatNumber(data.me.score)} <span className="text-sm font-normal text-ink-2">อันดับ {data.me.rank}/{data.me.of}</span></> : "-"}
            </Stat>
          )}
        </dl>
        <ButtonLink href={`/events/${id}/scoreboard`} variant="secondary">
          <ListNumbers size={18} aria-hidden />ตารางคะแนน
        </ButtonLink>
      </div>

      {data.preview && (
        <Note tone="warn">โหมดผู้ดูแล: ตรวจคำตอบได้ แต่ไม่บันทึกคะแนนและไม่แย่ง first blood</Note>
      )}

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-bold sm:text-4xl">โจทย์</h1>
          <p className="text-ink-2">
            แก้แล้ว <span className="tabular-nums">{solved}</span> จาก <span className="tabular-nums">{total}</span> โจทย์
          </p>
        </div>
        {total > 0 && (
          <div className="flex flex-[0_1_40rem] flex-wrap items-center gap-3">
            <div role="group" aria-label="กรองโจทย์" className="flex flex-wrap gap-1.5">
              {(
                [
                  ["all", "ทั้งหมด", total],
                  ["open", "ยังไม่แก้", total - solved],
                  ["done", "แก้แล้ว", solved],
                ] as const
              ).map(([k, label, n]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={filter === k}
                  onClick={() => setFilter(k)}
                  className={pillClass(filter === k)}
                >
                  {label} <span className="tabular-nums">{n}</span>
                </button>
              ))}
            </div>
            <label className="min-w-0 flex-[1_1_13rem]">
              <span className="sr-only">ค้นหาโจทย์</span>
              <Input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาโจทย์" icon={<MagnifyingGlass />} />
            </label>
          </div>
        )}
      </div>

      {groups.length === 0 ? (
        <Panel>
          <EmptyState icon={Flag} title="ยังไม่มีโจทย์" description="ยังไม่มีโจทย์ในการแข่งขันนี้ รอผู้จัดเพิ่มโจทย์" />
        </Panel>
      ) : visible.length === 0 ? (
        <Panel>
          <EmptyState
            icon={MagnifyingGlass}
            title="ไม่พบโจทย์"
            description="ไม่มีโจทย์ที่ตรงกับตัวกรองหรือคำค้นนี้"
            action={
              <Button variant="secondary" onClick={() => { setFilter("all"); setQ(""); }}>
                ล้างตัวกรอง
              </Button>
            }
          />
        </Panel>
      ) : (
        <div className="flex flex-col gap-6 lg:gap-4">
          {visible.map((g) => {
            const done = g.items.filter((c) => c.solved).length;
            return (
              <section key={g.name} aria-labelledby={`cat-${g.index}`} className="flex flex-col gap-3 lg:flex-row lg:gap-6">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 lg:w-49 lg:shrink-0 lg:flex-col lg:items-start lg:justify-center">
                  <h2 id={`cat-${g.index}`} className="text-lg font-semibold">
                    <CategoryLabel name={g.name} size={22} className="gap-2.5" />
                  </h2>
                  <div className="flex items-center gap-2.5">
                    <span aria-hidden className="flex flex-wrap gap-1">
                      {g.items.map((c) => (
                        <span key={c.id} className={cn("h-1 w-5 rounded-full", c.solved ? "bg-accent-fill" : "bg-line")} />
                      ))}
                    </span>
                    <span className="text-label text-ink-2 tabular-nums">แก้แล้ว {done}/{g.items.length}</span>
                  </div>
                </div>
                <ul className="grid min-w-0 flex-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
                  {g.shown.map((c) => (
                    <li key={c.id}>
                      <Tile c={c} who={who} onOpen={() => setOpenId(c.id)} />
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <Dialog
        open={open !== null}
        onClose={() => setOpenId(null)}
        title={open?.name ?? ""}
        description={open ? `${formatNumber(open.successScore)} คะแนน · ${open.solves === 0 ? "ยังไม่มีใครแก้ได้" : `${formatNumber(open.solves)} ${who}แก้แล้ว`}` : undefined}
      >
        {open && <ChallengeDetail key={open.id} data={data} c={open} onChange={reload} />}
      </Dialog>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-1.5 py-1">
      <dt className="text-sm text-ink-2">{label}</dt>
      <dd className="font-display text-2xl font-bold whitespace-nowrap tabular-nums">{children}</dd>
    </div>
  );
}

/** Solved = solid blue fill, unsolved = surface (DESIGN.md: solved tile). Visible text is the accessible name. */
function Tile({ c, who, onOpen }: { c: BoardChallenge; who: string; onOpen: () => void }) {
  const sub = c.solved ? "text-on-accent-2" : "text-ink-2";
  const blood = !c.solved && c.solves === 0 && c.firstBloodScore > 0;
  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        "flex h-19 w-full flex-col justify-between rounded-control border px-4 py-2.5 text-left transition-colors duration-120 ease-snap sm:h-23",
        c.solved
          ? "border-accent-fill bg-accent-fill text-on-accent hover:border-accent-hover hover:bg-accent-hover"
          : "border-line bg-surface hover:border-line-strong hover:bg-raised",
      )}
    >
      <span className="flex w-full items-center gap-2">
        <span className="min-w-0 flex-1 truncate text-md font-semibold">{c.name}</span>
        {blood && (
          <span className="inline-flex h-6 shrink-0 items-center gap-1 rounded-tag border border-line-strong px-2 text-xs font-semibold whitespace-nowrap">
            <Drop size={14} weight="fill" aria-hidden className="text-accent" />first blood +{c.firstBloodScore}
          </span>
        )}
        {c.solved && <CheckCircle size={22} weight="fill" aria-hidden className="shrink-0" />}
      </span>
      <span className="flex w-full items-baseline gap-1.5">
        <span className="font-display text-2xl leading-none font-bold tabular-nums">{formatNumber(c.successScore)}</span>
        <span className={cn("text-sm", sub)}>คะแนน</span>
        <span className="flex-1" />
        {c.solved ? (
          <span className="text-sm font-semibold">แก้แล้ว</span>
        ) : (
          <span className={cn("truncate text-sm tabular-nums", sub)}>
            {c.hardLevel && `${levelLabel[c.hardLevel]} · `}
            {c.solves === 0 ? "ยังไม่มีใครแก้" : `${formatNumber(c.solves)} ${who}แก้แล้ว`}
          </span>
        )}
      </span>
    </button>
  );
}

type Result = { result: "first_blood" | "success" | "fail" | "already_solved"; score: number; preview: boolean };

function ChallengeDetail({ data, c, onChange }: { data: BoardData; c: BoardChallenge; onChange: () => Promise<void> }) {
  const toast = useToast();
  const ev = api.events({ id: data.event.id }).challenges({ ecId: c.id });
  const template = c.answerType === "flag" ? `${data.event.flagPrefix}{}` : "";
  const [answer, setAnswer] = useState(template);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hintBusy, setHintBusy] = useState(false);
  const [confirmHint, setConfirmHint] = useState(false);
  const ended = data.event.phase.ended && !data.preview;
  const canHint = !c.hint && c.hasHint && !c.solved && !ended && !confirmHint;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    const res = await ev.submit.post({ answer });
    setBusy(false);
    if (res.error) return setError(errorMessage(res.error));
    setResult(res.data);
    if (res.data.result === "fail") setAnswer(template);
    await onChange();
  }

  async function unlockHint() {
    setHintBusy(true);
    const res = await ev.hint.post();
    setHintBusy(false);
    setConfirmHint(false);
    if (res.error) return toast(errorMessage(res.error), "fault");
    toast(res.data.charged < 0 ? `เปิดคำใบ้แล้ว ${res.data.charged} คะแนน` : "เปิดคำใบ้แล้ว");
    await onChange();
  }

  const chip = "inline-flex min-h-11 items-center gap-2 rounded-control border border-line-strong px-3.5 text-label transition-colors duration-120 hover:bg-raised";
  const hintId = `answer-${c.id}-hint`;
  const errId = `answer-${c.id}-error`;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex h-8 items-center rounded-lg bg-raised px-3 text-label font-medium">
          <CategoryLabel name={c.category} size={16} className="gap-2" />
        </span>
        {c.hardLevel && <Badge tone={levelTone[c.hardLevel]}>{levelLabel[c.hardLevel]}</Badge>}
        {c.firstBloodScore > 0 && <Badge tone="accent"><Drop size={12} weight="fill" aria-hidden />first blood +{c.firstBloodScore}</Badge>}
        {c.failScore < 0 && <Badge>ตอบผิด {c.failScore}</Badge>}
      </div>

      {c.description && <p className="leading-[1.75] whitespace-pre-line">{c.description}</p>}

      {(c.challengeUrl || c.files.length > 0 || canHint) && (
        <ul className="flex flex-wrap gap-2">
          {c.files.map((f) => (
            <li key={f.id} className="min-w-0">
              <a href={`/api/challenge-files/${f.id}/download?eventId=${data.event.id}`} className={chip}>
                <DownloadSimple size={18} aria-hidden className="shrink-0" />
                <span className="font-mono break-all">{f.fileName}</span>
                <span className="text-ink-2">{fileSize(f.size)}</span>
              </a>
            </li>
          ))}
          {c.challengeUrl && (
            <li className="min-w-0">
              <a href={c.challengeUrl} target="_blank" rel="noopener noreferrer" className={cn(chip, "py-2")}>
                <LinkSimple size={18} aria-hidden className="shrink-0" />
                <span className="font-mono break-all">{c.challengeUrl}</span>
              </a>
            </li>
          )}
          {canHint && (
            <li>
              <Button variant="secondary" onClick={() => setConfirmHint(true)}>
                <Lightbulb size={18} aria-hidden />เปิดคำใบ้{c.hintScore < 0 ? ` (หัก ${Math.abs(c.hintScore)} คะแนน)` : ""}
              </Button>
            </li>
          )}
        </ul>
      )}

      {c.hint ? (
        <div className="rounded-control border border-line bg-raised px-3.5 py-3">
          <p className="flex items-center gap-1.5 text-label font-semibold"><Lightbulb size={18} aria-hidden />คำใบ้</p>
          {/* Rendered as text, never HTML (B-24). */}
          <p className="mt-1 whitespace-pre-line">{c.hint}</p>
        </div>
      ) : (
        confirmHint && (
          <div className="flex flex-wrap items-center gap-2 rounded-control border border-line-strong px-3.5 py-3">
            <p className="flex-[1_1_12rem] text-label">
              เปิดคำใบ้{c.hintScore < 0 ? ` หัก ${Math.abs(c.hintScore)} คะแนน` : ""}{data.team ? " ทั้งทีมเห็นคำใบ้นี้" : ""}
            </p>
            <Button size="sm" variant="secondary" onClick={() => setConfirmHint(false)}>ยกเลิก</Button>
            <Button size="sm" loading={hintBusy} onClick={unlockHint}>เปิดคำใบ้</Button>
          </div>
        )
      )}

      <div role="status" aria-live="polite" className="empty:-mb-5">{result && <ResultBanner r={result} />}</div>

      {c.solved ? (
        !result && (
          <div className="flex items-center gap-3 rounded-xl bg-accent-fill px-4.5 py-3.5 text-on-accent">
            <CheckCircle size={24} weight="fill" aria-hidden className="shrink-0" />
            <p><strong className="font-semibold">แก้แล้ว</strong> {data.team ? "ทีมของคุณแก้โจทย์นี้แล้ว" : "คุณแก้โจทย์นี้แล้ว"}</p>
          </div>
        )
      ) : ended ? (
        <Note>หมดเวลาการแข่งขันแล้ว ส่งคำตอบไม่ได้</Note>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-2">
          <label htmlFor={`answer-${c.id}`} className="text-label font-semibold">{c.answerType === "flag" ? "flag" : "คำตอบ"}</label>
          <div className="flex flex-wrap gap-2">
            <Input
              id={`answer-${c.id}`}
              value={answer}
              onChange={(e) => {
                setAnswer(e.target.value);
                setError(null);
              }}
              onFocus={(e) => {
                // Put the caret inside the braces of the prefilled CoE{} template.
                const v = e.currentTarget.value;
                if (v === template && template) requestAnimationFrame(() => e.target.setSelectionRange(v.length - 1, v.length - 1));
              }}
              required
              autoComplete="off"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={1024}
              aria-invalid={error ? true : undefined}
              aria-describedby={[c.answerType === "flag" ? hintId : "", error ? errId : ""].filter(Boolean).join(" ") || undefined}
              className="min-w-0 flex-[1_1_14rem] font-mono"
            />
            <Button type="submit" loading={busy} disabled={answer.trim() === "" || answer === template} className="max-sm:flex-1">
              <Flag size={18} aria-hidden />ส่งคำตอบ
            </Button>
          </div>
          {c.answerType === "flag" && (
            <p id={hintId} className="text-sm text-ink-2">
              รูปแบบ <code className="font-mono text-ink">{data.event.flagPrefix}{"{...}"}</code> ตัวพิมพ์เล็กและใหญ่มีผล
            </p>
          )}
          {error && (
            <div id={errId}>
              <Note tone="fault" role="alert">{error}</Note>
            </div>
          )}
        </form>
      )}
    </div>
  );
}

function ResultBanner({ r }: { r: Result }) {
  if (r.preview)
    return r.result === "success" ? (
      <Note tone="ok">คำตอบถูกต้อง (โหมดผู้ดูแล ไม่บันทึกคะแนน)</Note>
    ) : (
      <Note tone="fault">คำตอบไม่ถูกต้อง (โหมดผู้ดูแล)</Note>
    );
  switch (r.result) {
    case "first_blood":
      return (
        // The one loud moment on the board: solid blue.
        <div className="rounded-xl bg-accent-fill px-4.5 py-3.5 text-on-accent">
          <p className="flex items-center gap-2 font-display text-2xl font-bold"><Drop size={24} weight="fill" aria-hidden />First blood</p>
          <p className="text-on-accent-2">คุณแก้โจทย์นี้ได้เป็นคนแรก ได้ {signed(r.score)} คะแนน</p>
        </div>
      );
    case "success":
      return (
        <Note tone="ok">ถูกต้อง ได้ {signed(r.score)} คะแนน</Note>
      );
    case "fail":
      return (
        <Note tone="fault">flag ไม่ถูกต้อง ตรวจตัวพิมพ์เล็กใหญ่แล้วลองใหม่{r.score < 0 ? ` (${r.score} คะแนน)` : ""}</Note>
      );
    default:
      return <Note>โจทย์นี้แก้แล้ว คำตอบนี้ไม่ถูกนับคะแนน</Note>;
  }
}
