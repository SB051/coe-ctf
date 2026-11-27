import Link from "next/link";
import { Badge, EmptyState, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { formatDateTime, formatNumber } from "@/lib/format";
import { DeleteTxButton } from "./team-forms";
import { roleLabel, txStatusLabel, userLabel, type CompetitorRow, type TeamRow, type TxRow } from "./utils";

export function CompetitorsTable({ rows, teamEvent }: { rows: CompetitorRow[]; teamEvent: boolean }) {
  const sorted = [...rows].sort((a, b) => b.score - a.score);
  return (
    <Panel title="ผู้เข้าแข่งขัน" description={`${rows.length} คน · คะแนนรวมจากทุกรายการในตารางคะแนนของผู้ใช้`} flush>
      {rows.length === 0 ? (
        <EmptyState title="ยังไม่มีผู้เข้าแข่งขัน" description="ผู้เล่นจะปรากฏเมื่อเข้าร่วมด้วยรหัสการแข่งขัน" />
      ) : (
        <Table caption="ผู้เข้าแข่งขัน">
          <THead>
            <tr>
              <Th>ชื่อ</Th>
              <Th>ชื่อผู้ใช้</Th>
              <Th>บทบาท</Th>
              {teamEvent && <Th>ทีม</Th>}
              <Th numeric>คะแนน</Th>
            </tr>
          </THead>
          <TBody>
            {sorted.map((r) => (
              <Tr key={r.id}>
                <Td className="font-medium">{userLabel(r.user)}</Td>
                <Td className="text-ink-2">{r.user.username ?? r.user.email}</Td>
                <Td><Badge tone={r.role === "contributor" ? "outline" : "neutral"}>{roleLabel[r.role]}</Badge></Td>
                {teamEvent && (
                  <Td>
                    {r.team ? (
                      <span className="inline-flex items-center gap-2">
                        {r.team.name}
                        {r.team.status === "deleted" && <Badge>ลบแล้ว</Badge>}
                      </span>
                    ) : (
                      <span className="text-ink-2">ยังไม่มีทีม</span>
                    )}
                  </Td>
                )}
                <Td numeric>{formatNumber(r.score)}</Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      )}
    </Panel>
  );
}

export function TeamsTable({ rows, showEvent, linkable = true }: { rows: TeamRow[]; showEvent?: boolean; linkable?: boolean }) {
  if (rows.length === 0) return <EmptyState title="ยังไม่มีทีม" description="ทีมจะปรากฏที่นี่เมื่อผู้เล่นสร้างทีมในช่วงเปิดรับสมัคร" />;
  return (
    <Table caption="ทีม">
      <THead>
        <tr>
          <Th>ทีม</Th>
          {showEvent && <Th>การแข่งขัน</Th>}
          <Th>สมาชิก</Th>
          <Th>สถานะ</Th>
        </tr>
      </THead>
      <TBody>
        {rows.map((t) => (
          <Tr key={t.id}>
            <Td className="font-medium">
              {linkable ? <Link href={`/admin/teams/${t.id}`} className="underline-offset-2 hover:underline">{t.name}</Link> : t.name}
            </Td>
            {showEvent && <Td>{t.event.name}</Td>}
            <Td className="min-w-48 text-ink-2">{t.members.map((m) => userLabel(m.user)).join(", ") || "-"}</Td>
            <Td>{t.status === "active" ? <Badge tone="accent">ใช้งาน</Badge> : <Badge>ลบแล้ว</Badge>}</Td>
          </Tr>
        ))}
      </TBody>
    </Table>
  );
}

const txTone = { first_blood: "strong", success: "accent", fail: "neutral", hint: "outline" } as const;

export function LedgerTable({ eventId, rows, readOnly }: { eventId: string; rows: TxRow[]; readOnly?: boolean }) {
  if (rows.length === 0) return <EmptyState title="ไม่มีรายการคะแนน" description="รายการจะปรากฏเมื่อผู้เล่นส่งคำตอบหรือเปิดคำใบ้ ลองเปลี่ยนตัวกรอง" />;
  return (
    <Table caption="รายการคะแนน">
      <THead>
        <tr>
          <Th>เวลา</Th>
          <Th>ผู้เล่น</Th>
          <Th>ทีม</Th>
          <Th>โจทย์</Th>
          {!readOnly && <Th>คำตอบ</Th>}
          <Th>ผล</Th>
          <Th numeric>คะแนน</Th>
          {!readOnly && <Th><span className="sr-only">การจัดการ</span></Th>}
        </tr>
      </THead>
      <TBody>
        {rows.map((r) => (
          <Tr key={r.id}>
            <Td className="whitespace-nowrap">{formatDateTime(r.createdAt)}</Td>
            <Td className="font-medium">{userLabel(r.user)}</Td>
            <Td>{r.team?.name ?? <span className="text-ink-2">-</span>}</Td>
            <Td className="min-w-40">{r.eventChallenge.challenge.name}</Td>
            {!readOnly && <Td className="max-w-64 font-mono text-xs break-all">{r.answer || <span className="font-sans text-ink-2">-</span>}</Td>}
            <Td><Badge tone={txTone[r.status]}>{txStatusLabel[r.status]}</Badge></Td>
            <Td numeric>{r.score > 0 ? `+${r.score}` : r.score}</Td>
            {!readOnly && (
              <Td className="text-right">
                <DeleteTxButton eventId={eventId} txId={r.id} who={userLabel(r.user)} />
              </Td>
            )}
          </Tr>
        ))}
      </TBody>
    </Table>
  );
}
