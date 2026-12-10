import { PencilSimple, Plus } from "@phosphor-icons/react/dist/ssr";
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
  const first = (data.page - 1) * data.pageSize;
  // Detail links carry the list filters so its back link returns to the same filtered page.
  const keep = listHref(params, query.page).replace("/admin/accounts", "");

  return (
    <>
      <AdminPageHeader
        title="บัญชีผู้ใช้"
        description="ค้นหา แก้ไขบทบาท ระงับหรือกู้คืนบัญชี และรีเซ็ตรหัสผ่าน"
        actions={<ButtonLink href="/admin/accounts/new"><Plus aria-hidden size={18} />สร้างบัญชี</ButtonLink>}
      />
      <div className="flex flex-col gap-5">
        <UserFilters query={query} organizations={orgs ?? []} />

        <Panel flush>
          {data.items.length === 0 ? (
            <EmptyState
              title={filtered ? "ไม่พบผู้ใช้ที่ตรงกับตัวกรอง" : "ยังไม่มีผู้ใช้"}
              description={filtered ? "ลองคำค้นอื่น หรือล้างตัวกรองเพื่อดูทุกบัญชี" : "สร้างบัญชีแรกได้จากปุ่มด้านล่าง"}
              action={filtered ? <ButtonLink href="/admin/accounts" size="sm" variant="secondary">ล้างตัวกรอง</ButtonLink> : <ButtonLink href="/admin/accounts/new" size="sm">สร้างบัญชี</ButtonLink>}
            />
          ) : (
            <Table caption="รายชื่อผู้ใช้">
              <THead>
                <tr>
                  <Th numeric className="hidden lg:table-cell">#</Th>
                  <Th>ชื่อ</Th>
                  <Th className="hidden lg:table-cell">ชื่อ-นามสกุล</Th>
                  <Th className="hidden md:table-cell">อีเมล</Th>
                  <Th className="hidden xl:table-cell">โทรศัพท์</Th>
                  <Th>บทบาท</Th>
                  <Th className="hidden sm:table-cell">สถานะ</Th>
                  <Th className="w-14 text-right"><span className="sr-only">จัดการ</span></Th>
                </tr>
              </THead>
              <TBody>
                {data.items.map((u, i) => {
                  const name = u.name || u.username || "(ไม่มีชื่อ)";
                  return (
                    <Tr key={u.id}>
                      <Td numeric className="hidden text-ink-2 lg:table-cell">{first + i + 1}</Td>
                      <Td className="min-w-0">
                        <Link href={`/admin/accounts/${u.id}${keep}`} className="font-semibold break-words underline-offset-2 hover:underline">
                          {name}
                        </Link>
                        {u.username && <div className="font-mono text-sm text-ink-2">{u.username}</div>}
                        {/* Status column is hidden on phones; repeat it here when it needs attention. */}
                        {u.status !== "active" && <div className="mt-1 sm:hidden"><Badge tone={statusTone[u.status]}>{statusLabel[u.status]}</Badge></div>}
                      </Td>
                      <Td className="hidden whitespace-nowrap lg:table-cell">{`${u.firstName} ${u.lastName}`.trim() || "-"}</Td>
                      <Td className="hidden break-all text-ink-2 md:table-cell">{u.email}</Td>
                      <Td className="hidden tabular-nums xl:table-cell">{u.phoneNumber || "-"}</Td>
                      <Td>
                        <div className="flex flex-wrap gap-1">
                          {u.roles.map((r) => <Badge key={r} tone={r === "admin" ? "strong" : "neutral"}>{roleLabel[r]}</Badge>)}
                        </div>
                      </Td>
                      <Td className="hidden sm:table-cell"><Badge tone={statusTone[u.status]}>{statusLabel[u.status]}</Badge></Td>
                      <Td>
                        <Link
                          href={`/admin/accounts/${u.id}${keep}`}
                          aria-label={`แก้ไข ${name}`}
                          title="แก้ไข"
                          className="ml-auto grid size-10 place-items-center rounded-control text-ink transition-colors duration-120 hover:bg-raised"
                        >
                          <PencilSimple aria-hidden size={20} />
                        </Link>
                      </Td>
                    </Tr>
                  );
                })}
              </TBody>
            </Table>
          )}
        </Panel>

        {data.items.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-label text-ink-2">
              แสดง <span className="tabular-nums">{formatNumber(first + 1)}–{formatNumber(first + data.items.length)}</span> จาก{" "}
              <span className="tabular-nums">{formatNumber(data.total)}</span> บัญชี
            </p>
            {pageCount > 1 && <Pagination page={data.page} pageCount={pageCount} hrefFor={(p) => listHref(params, p)} />}
          </div>
        )}
      </div>
    </>
  );
}
