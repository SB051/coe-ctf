import type { Metadata } from "next";
import { Pagination, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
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
    <div className="flex flex-col gap-6">
      <Panel title="ตัวกรอง">
        <FilterForm
          submitLabel="กรอง"
          className="grid items-end gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_1fr_auto]"
          fields={[
            { name: "ec", label: "โจทย์", defaultValue: sp.ec, options: (challenges.data ?? []).map((c) => [c.id, c.challenge.name]) },
            { name: "status", label: "ผล", defaultValue: status, options: statuses.map((s) => [s, txStatusLabel[s]]) },
            ...(event.type === "team"
              ? [{ name: "team", label: "ทีม", defaultValue: sp.team, options: (teams.data?.items ?? []).map((t): [string, string] => [t.id, t.name]) }]
              : []),
          ]}
        />
      </Panel>
      <Panel
        title="รายการคะแนน"
        description={`${total} รายการ ใหม่สุดก่อน · การลบเป็นการแก้ไขโดยผู้ดูแลเท่านั้น ระบบบันทึกผู้ลบ เวลา และเหตุผล`}
        flush
      >
        <LedgerTable eventId={id} rows={ledger.data?.items ?? []} />
        <div className="flex justify-end px-4 py-3 empty:hidden">
          <Pagination page={page} pageCount={Math.ceil(total / 20)} hrefFor={(p) => `/admin/events/${id}/ledger?${qs(p)}`} />
        </div>
      </Panel>
      {!!corrections.data?.length && (
        <Panel title="ประวัติการลบรายการคะแนน" description="100 รายการล่าสุด" flush>
          <Table>
            <THead>
              <Tr>
                <Th>เวลา</Th>
                <Th>ผู้ลบ</Th>
                <Th numeric>คะแนนที่ลบ</Th>
                <Th>เหตุผล</Th>
              </Tr>
            </THead>
            <TBody>
              {corrections.data.map((c) => (
                <Tr key={c.id}>
                  <Td className="whitespace-nowrap">{formatDateTime(c.deletedAt)}</Td>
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
