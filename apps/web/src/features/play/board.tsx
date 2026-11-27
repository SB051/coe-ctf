"use client";
import { CheckCircle, DownloadSimple, Drop, Flag, LinkSimple, Lightbulb } from "@phosphor-icons/react";
import Link from "next/link";
import { useState } from "react";
import { Badge, categoryChannel, channelFill } from "@/components/ui/badge";
import { Button, ButtonLink } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/field";
import { Panel } from "@/components/ui/panel";
import { useToast } from "@/components/ui/toast";
import { api } from "@/lib/api";
import { cn } from "@/lib/cn";
import { formatNumber } from "@/lib/format";
import { usePolling } from "./hooks";
import { byCategory, errorMessage, fileSize, levelLabel, levelTone, signed } from "./lib";
import { Countdown } from "./countdown";
import type { BoardChallenge, BoardData } from "./types";

export function Board({ initial }: { initial: BoardData }) {
  const id = initial.event.id;
  const [data, reload] = usePolling(initial, async () => (await api.events({ id }).board.get()).data, 30_000);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = data.challenges.find((c) => c.id === openId) ?? null;
  const groups = byCategory(data.categories, data.challenges);
  const solved = data.challenges.filter((c) => c.solved).length;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm text-ink-2">
            <Link href={`/events/${id}`} className="hover:underline">{data.event.name}</Link>
          </p>
          <h1 className="font-display text-xl font-semibold sm:text-2xl">โจทย์</h1>
        </div>
        <ButtonLink href={`/events/${id}/scoreboard`} variant="secondary" size="sm">ตารางคะแนน</ButtonLink>
      </div>

      {data.preview && (
        <p className="rounded-control border border-warn-ink/40 bg-signal/15 px-3 py-2 text-sm text-warn-ink">
          โหมดผู้ดูแล: ตรวจคำตอบได้ แต่ไม่บันทึกคะแนนและไม่แย่ง first blood
        </p>
      )}

      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-panel border border-line bg-line sm:grid-cols-3 lg:grid-cols-[minmax(15rem,1.4fr)_repeat(auto-fit,minmax(8rem,1fr))]">
        <Stat label="เวลาที่เหลือ" wide>
          <Countdown startedAt={data.event.startedAt} endedAt={data.event.endedAt} />
        </Stat>
        {data.team && (
          <>
            <Stat label={`คะแนนทีม ${data.team.name}`}>{formatNumber(data.team.score)}</Stat>
            <Stat label="อันดับทีม">{data.team.rank}<span className="text-base text-ink-2">/{data.team.of}</span></Stat>
          </>
        )}
        <Stat label="คะแนนของฉัน">{data.me ? formatNumber(data.me.score) : "-"}</Stat>
        <Stat label="อันดับของฉัน">{data.me ? <>{data.me.rank}<span className="text-base text-ink-2">/{data.me.of}</span></> : "-"}</Stat>
        {!data.team && <Stat label="แก้ได้">{solved}<span className="text-base text-ink-2">/{data.challenges.length}</span></Stat>}
      </dl>

      {groups.length === 0 ? (
        <Panel><p className="text-ink-2">ยังไม่มีโจทย์ในการแข่งขันนี้ รอผู้จัดเพิ่มโจทย์</p></Panel>
      ) : (
        <div className="grid items-start gap-6 xl:grid-cols-2">
          {groups.map((g) => (
            <Panel
              key={g.name}
              title={
                <span className="flex items-center gap-2">
                  <span aria-hidden className={cn("size-2.5 rounded-full", channelFill[categoryChannel(g.index)])} />
                  {g.name}
                </span>
              }
              description={`${g.items.filter((c) => c.solved).length}/${g.items.length} ข้อ`}
              flush
            >
              <ul className="divide-y divide-line">
                {g.items.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      onClick={() => setOpenId(c.id)}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-[120ms] hover:bg-paper/60 sm:px-5"
                    >
                      <span aria-hidden className={cn("h-10 w-1 shrink-0 rounded-full", channelFill[categoryChannel(g.index)])} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{c.name}</span>
                        <span className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-2">
                          {c.hardLevel && <Badge tone={levelTone[c.hardLevel]}>{levelLabel[c.hardLevel]}</Badge>}
                          <span>{c.solves === 0 ? "ยังไม่มีใครแก้ได้" : `แก้ได้ ${formatNumber(c.solves)}`}</span>
                          {c.solves === 0 && c.firstBloodScore > 0 && (
                            <span className="flex items-center gap-1 text-fault"><Drop size={14} weight="fill" aria-hidden />+{c.firstBloodScore}</span>
                          )}
                        </span>
                      </span>
                      <span className="flex flex-col items-end gap-1">
                        <span className="font-display text-lg font-semibold tabular-nums">{c.successScore}</span>
                        {c.solved ? (
                          <Badge tone="ok"><CheckCircle size={14} weight="fill" aria-hidden />แก้แล้ว</Badge>
                        ) : (
                          <span className="text-xs text-ink-2">คะแนน</span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          ))}
        </div>
      )}

      <Dialog open={open !== null} onClose={() => setOpenId(null)} title={open?.name ?? ""} description={open ? `${open.category} · ${formatNumber(open.successScore)} คะแนน` : undefined}>
        {open && <ChallengeDetail key={open.id} data={data} c={open} onChange={reload} />}
      </Dialog>
    </div>
  );
}

function Stat({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={cn("bg-surface px-4 py-3", wide && "col-span-2 sm:col-span-1")}>
      <dt className="truncate text-sm text-ink-2">{label}</dt>
      <dd className="font-display text-2xl font-semibold whitespace-nowrap tabular-nums">{children}</dd>
    </div>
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

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap gap-2">
        {c.hardLevel && <Badge tone={levelTone[c.hardLevel]}>{levelLabel[c.hardLevel]}</Badge>}
        <Badge>แก้ได้ {formatNumber(c.solves)}</Badge>
        {c.firstBloodScore > 0 && <Badge tone="fault"><Drop size={12} weight="fill" aria-hidden />first blood +{c.firstBloodScore}</Badge>}
        {c.failScore < 0 && <Badge>ตอบผิด {c.failScore}</Badge>}
      </div>

      {c.description && <p className="whitespace-pre-line">{c.description}</p>}

      {c.answerType === "flag" && (
        <p className="text-sm text-ink-2">
          รูปแบบคำตอบ <code className="font-mono text-ink">{data.event.flagPrefix}{"{...}"}</code>
        </p>
      )}

      {(c.challengeUrl || c.files.length > 0) && (
        <ul className="flex flex-col gap-1.5 text-sm">
          {c.challengeUrl && (
            <li>
              <a href={c.challengeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-10 items-center gap-2 break-all underline">
                <LinkSimple size={16} aria-hidden className="shrink-0" />{c.challengeUrl}
              </a>
            </li>
          )}
          {c.files.map((f) => (
            <li key={f.id}>
              <a href={`/api/challenge-files/${f.id}/download?eventId=${data.event.id}`} className="inline-flex min-h-10 items-center gap-2 underline">
                <DownloadSimple size={16} aria-hidden className="shrink-0" />
                <span className="font-mono break-all">{f.fileName}</span>
                <span className="text-ink-2 no-underline">({fileSize(f.size)})</span>
              </a>
            </li>
          ))}
        </ul>
      )}

      {c.hint ? (
        <div className="rounded-control border border-line bg-paper px-3 py-2">
          <p className="flex items-center gap-1.5 text-sm font-medium"><Lightbulb size={16} aria-hidden />คำใบ้</p>
          {/* Rendered as text, never HTML (B-24). */}
          <p className="mt-1 whitespace-pre-line">{c.hint}</p>
        </div>
      ) : (
        c.hasHint && !c.solved && !ended && (
          confirmHint ? (
            <div className="flex flex-wrap items-center gap-2 rounded-control border border-line bg-paper px-3 py-2">
              <p className="flex-1 text-sm">
                เปิดคำใบ้{c.hintScore < 0 ? ` หัก ${Math.abs(c.hintScore)} คะแนน` : ""}{data.team ? " ทั้งทีมเห็นคำใบ้นี้" : ""}
              </p>
              <Button size="sm" variant="secondary" onClick={() => setConfirmHint(false)}>ยกเลิก</Button>
              <Button size="sm" loading={hintBusy} onClick={unlockHint}>เปิดคำใบ้</Button>
            </div>
          ) : (
            <div>
              <Button size="sm" variant="secondary" onClick={() => setConfirmHint(true)}>
                <Lightbulb size={16} aria-hidden />เปิดคำใบ้{c.hintScore < 0 ? ` (${c.hintScore})` : ""}
              </Button>
            </div>
          )
        )
      )}

      <div role="status" aria-live="polite">{result && <ResultBanner r={result} />}</div>

      {c.solved ? (
        !result && (
          <p className="flex items-center gap-2 rounded-control border border-ok/40 bg-ok/8 px-3 py-2 text-ok">
            <CheckCircle size={18} weight="fill" aria-hidden />{data.team ? "ทีมของคุณแก้โจทย์นี้แล้ว" : "คุณแก้โจทย์นี้แล้ว"}
          </p>
        )
      ) : ended ? (
        <p className="rounded-control border border-line bg-paper px-3 py-2 text-ink-2">หมดเวลาการแข่งขันแล้ว ส่งคำตอบไม่ได้</p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-1.5">
          <label htmlFor={`answer-${c.id}`} className="text-sm font-medium">คำตอบ</label>
          <div className="flex flex-col gap-2 sm:flex-row">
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
              aria-describedby={error ? `answer-${c.id}-error` : undefined}
              className="font-mono"
            />
            <Button type="submit" loading={busy} disabled={answer.trim() === "" || answer === template}>
              <Flag size={16} aria-hidden />ส่งคำตอบ
            </Button>
          </div>
          {error && <p id={`answer-${c.id}-error`} className="text-sm text-fault">{error}</p>}
        </form>
      )}
    </div>
  );
}

function ResultBanner({ r }: { r: Result }) {
  if (r.preview)
    return r.result === "success" ? (
      <p className="rounded-control border border-ok/40 bg-ok/8 px-3 py-2 text-ok">คำตอบถูกต้อง (โหมดผู้ดูแล ไม่บันทึกคะแนน)</p>
    ) : (
      <p className="rounded-control border border-fault/40 bg-fault/6 px-3 py-2 text-fault">คำตอบไม่ถูกต้อง (โหมดผู้ดูแล)</p>
    );
  switch (r.result) {
    case "first_blood":
      return (
        <div className="rounded-control border border-[#d9ad00] bg-signal px-4 py-3 text-ink">
          <p className="flex items-center gap-2 font-display text-xl font-bold"><Drop size={22} weight="fill" aria-hidden className="text-fault" />First blood</p>
          <p>คุณแก้โจทย์นี้ได้เป็นคนแรก ได้ {signed(r.score)} คะแนน</p>
        </div>
      );
    case "success":
      return (
        <p className="flex items-center gap-2 rounded-control border border-ok/40 bg-ok/8 px-3 py-2 text-ok">
          <CheckCircle size={18} weight="fill" aria-hidden />ถูกต้อง ได้ {signed(r.score)} คะแนน
        </p>
      );
    case "fail":
      return (
        <p className="rounded-control border border-fault/40 bg-fault/6 px-3 py-2 text-fault">
          flag ไม่ถูกต้อง ตรวจตัวพิมพ์เล็กใหญ่แล้วลองใหม่{r.score < 0 ? ` (${r.score} คะแนน)` : ""}
        </p>
      );
    default:
      return <p className="rounded-control border border-line bg-paper px-3 py-2 text-ink-2">โจทย์นี้แก้แล้ว คำตอบนี้ไม่ถูกนับคะแนน</p>;
  }
}
