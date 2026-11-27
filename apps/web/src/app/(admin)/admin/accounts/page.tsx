import type { Metadata } from "next";
import Link from "next/link";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Badge, ButtonLink, EmptyState, Pagination, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { UserFilters } from "@/features/admin-users/filters";
import { listHref, roleLabel, statusLabel, statusTone, toQuery, type ListParams } from "@/features/admin-users/logic";
import { serverApi } from "@/lib/api-server";
import { formatNumber } from "@/lib/format";

export const metadata: Metadata = { title: "บัญชีผู้ใช้" };

export default async function AccountsPage({ searchParams }: { searchParams: Promise<ListParams> }) {
  const params = await searchParams;
  const query = toQuery(params);
  const { api } = await serverApi();
  const [{ data, error }, { data: orgs }] = await Promise.all([api.admin.accounts.get({ query }), api.admin.accounts.organizations.get()]);
  if (error || !data) throw new Error("โหลดรายชื่อผู้ใช้ไม่สำเร็จ");
  const pageCount = Math.ceil(data.total / data.pageSize);
  const filtered = Boolean(query.search || query.status || query.role || query.organizationId);

  return (
    <>
      <AdminPageHeader
        title="บัญชีผู้ใช้"
        description="ค้นหา แก้ไขบทบาท ระงับหรือกู้คืนบัญชี และรีเซ็ตรหัสผ่าน"
        actions={<ButtonLink href="/admin/accounts/new">สร้างบัญชี</ButtonLink>}
      />
      <div className="flex flex-col gap-6">
        <Panel>
          <UserFilters query={query} organizations={orgs ?? []} />
        </Panel>

        <Panel title="รายชื่อผู้ใช้" description={`${formatNumber(data.total)} บัญชี`} flush>
          {data.items.length === 0 ? (
            <EmptyState
              title={filtered ? "ไม่พบผู้ใช้ที่ตรงกับตัวกรอง" : "ยังไม่มีผู้ใช้"}
              description={filtered ? "ลองคำค้นอื่น หรือล้างตัวกรองเพื่อดูทุกบัญชี" : "สร้างบัญชีแรกได้จากปุ่มด้านล่าง"}
              action={filtered ? <ButtonLink href="/admin/accounts" size="sm" variant="secondary">ล้างตัวกรอง</ButtonLink> : <ButtonLink href="/admin/accounts/new" size="sm">สร้างบัญชี</ButtonLink>}
            />
          ) : (
            <>
              <Table caption="รายชื่อผู้ใช้">
                <THead>
                  <tr>
                    <Th numeric>#</Th>
                    <Th>ชื่อที่แสดง</Th>
                    <Th>ชื่อ-นามสกุล</Th>
                    <Th>อีเมล</Th>
                    <Th>โทรศัพท์</Th>
                    <Th>บทบาท</Th>
                    <Th>สถานะ</Th>
                  </tr>
                </THead>
                <TBody>
                  {data.items.map((u, i) => (
                    <Tr key={u.id}>
                      <Td numeric className="text-ink-2">{(data.page - 1) * data.pageSize + i + 1}</Td>
                      <Td>
                        <Link href={`/admin/accounts/${u.id}`} className="font-medium underline-offset-2 hover:underline">
                          {u.name || u.username || "(ไม่มีชื่อ)"}
                        </Link>
                        {u.username && <div className="font-mono text-xs text-ink-2">{u.username}</div>}
                        {/* Status column is off-screen on phones; repeat it here. */}
                        {u.status !== "active" && <div className="mt-1 sm:hidden"><Badge tone={statusTone[u.status]}>{statusLabel[u.status]}</Badge></div>}
                      </Td>
                      <Td className="whitespace-nowrap">{`${u.firstName} ${u.lastName}`.trim() || "-"}</Td>
                      <Td>{u.email}</Td>
                      <Td className="tabular-nums">{u.phoneNumber || "-"}</Td>
                      <Td>
                        <div className="flex flex-wrap gap-1">
                          {u.roles.map((r) => <Badge key={r} tone={r === "admin" ? "strong" : "neutral"}>{roleLabel[r]}</Badge>)}
                        </div>
                      </Td>
                      <Td><Badge tone={statusTone[u.status]}>{statusLabel[u.status]}</Badge></Td>
                    </Tr>
                  ))}
                </TBody>
              </Table>
              {pageCount > 1 && (
                <div className="flex justify-end border-t border-line px-4 py-3">
                  <Pagination page={data.page} pageCount={pageCount} hrefFor={(p) => listHref(params, p)} />
                </div>
              )}
            </>
          )}
        </Panel>
      </div>
    </>
  );
}
