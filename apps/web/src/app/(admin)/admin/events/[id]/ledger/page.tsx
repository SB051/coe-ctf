import type { Metadata } from "next";
import { Note, Pagination, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { formatDateTime } from "@/lib/format";
import { LedgerTable } from "@/features/admin-events/sections";
import { getEvent } from "@/features/admin-events/server";
import { txStatusLabel } from "@/features/admin-events/utils";
import { FilterForm } from "@/features/admin-events/filter-form";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "ตารางคะแนน" };
const statuses = Object.keys(txStatusLabel) as Array<keyof typeof txStatusLabel>;

type Search = { ec?: string; status?: string; team?: string; page?: string };

export default async function LedgerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Search> }) {
  const { id } = await params;
  const sp = await searchParams;
  const page = Math.max(1, Number(sp.page) || 1);
  const status = statuses.find((s) => s === sp.status);
  const { api } = await serverApi();
  const ev = api.admin.events({ id });
  const [event, challenges, teams, ledger, corrections] = await Promise.all([
    getEvent(id),
    ev.challenges.get(),
    ev.teams.get({ query: { pageSize: 100 } }),
    ev.transactions.get({ query: { page, eventChallengeId: sp.ec || undefined, teamId: sp.team || undefined, status } }),
    ev.corrections.get(),
  ]);
  const total = ledger.data?.total ?? 0;
  const qs = (p: number) => new URLSearchParams({ ...(sp.ec && { ec: sp.ec }), ...(status && { status }), ...(sp.team && { team: sp.team }), page: String(p) }).toString();

  return (
    <div className="flex flex-col gap-5">
      <Note>รายการใหม่สุดอยู่บนสุด การลบเป็นการแก้ไขโดยผู้ดูแลเท่านั้น ระบบบันทึกผู้ลบ เวลา และเหตุผลไว้ในประวัติด้านล่าง</Note>
      <FilterForm
        submitLabel="กรอง"
        fields={[
          { name: "ec", label: "โจทย์", defaultValue: sp.ec, options: (challenges.data ?? []).map((c) => [c.id, c.challenge.name]) },
          { name: "status", label: "ผลการส่ง", defaultValue: status, options: statuses.map((s) => [s, txStatusLabel[s]]) },
          ...(event.type === "team"
            ? [{ name: "team", label: "ทีม", defaultValue: sp.team, options: (teams.data?.items ?? []).map((t): [string, string] => [t.id, t.name]) }]
            : []),
        ]}
      />
      <Panel title="รายการคะแนน" description={`${total} รายการ`} flush>
        <LedgerTable eventId={id} rows={ledger.data?.items ?? []} />
        <div className="flex justify-end border-t border-line px-4 py-3 empty:hidden">
          <Pagination page={page} pageCount={Math.ceil(total / 20)} hrefFor={(p) => `/admin/events/${id}/ledger?${qs(p)}`} />
        </div>
      </Panel>
      {!!corrections.data?.length && (
        <Panel title="ประวัติการลบรายการคะแนน" description="100 รายการล่าสุด" flush>
          <Table caption="ประวัติการลบรายการคะแนน">
            <THead>
              <tr>
                <Th>เวลา</Th>
                <Th>ผู้ลบ</Th>
                <Th numeric>คะแนนที่ลบ</Th>
                <Th>เหตุผล</Th>
              </tr>
            </THead>
            <TBody>
              {corrections.data.map((c) => (
                <Tr key={c.id}>
                  <Td className="text-sm whitespace-nowrap text-ink-2 tabular-nums">{formatDateTime(c.deletedAt)}</Td>
                  <Td>{c.deletedBy.name || c.deletedBy.username}</Td>
                  <Td numeric>{String((c.snapshot as { score?: number }).score ?? "")}</Td>
                  <Td>{c.reason}</Td>
                </Tr>
              ))}
            </TBody>
          </Table>
        </Panel>
      )}
    </div>
  );
}
