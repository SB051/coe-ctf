import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { EmptyState, Panel, Table, TBody, Td, Th, THead, Tr } from "@/components/ui";
import { FilterBar, ListFooter, StatusBadge } from "@/features/admin-content/list-parts";
import { formatSize, one, pageHref } from "@/features/admin-content/list-query";
import { CopyUrl, MediaUpload } from "@/features/admin-content/media-upload";
import { StatusAction } from "@/features/admin-content/status-action";
import { serverApi } from "@/lib/api-server";
import { formatDateTime } from "@/lib/format";

export const metadata: Metadata = { title: "ไฟล์สื่อ" };

export default async function MediaPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const params = { search: one(sp.search), status: one(sp.status), page: one(sp.page) };
  const status = params.status === "active" || params.status === "deleted" ? params.status : "";
  const { api } = await serverApi();
  const { data, error } = await api.admin.media.get({ query: { ...params, status } });
  if (error || !data) throw new Error("โหลดไฟล์สื่อไม่สำเร็จ");

  return (
    <>
      <AdminPageHeader title="ไฟล์สื่อ" description="รูปภาพสำหรับเนื้อหาคอร์สและรายละเอียดโจทย์ คัดลอกลิงก์ไปวางในเนื้อหาได้" />
      <div className="flex flex-col gap-6">
        <Panel title="อัปโหลดรูปภาพ" description="PNG, JPEG, WebP หรือ GIF ไม่เกิน 5 MB ทุกคนที่มีลิงก์เปิดรูปได้">
          <MediaUpload />
        </Panel>
        <Panel flush>
          <FilterBar action="/admin/media" search={{ name: "search", value: params.search, placeholder: "ค้นหาด้วยชื่อไฟล์" }} status={status} />
          {data.items.length === 0 ? (
            <EmptyState title="ไม่พบไฟล์สื่อ" description="อัปโหลดรูปภาพแรกจากช่องด้านบน" />
          ) : (
            <Table caption="รายการไฟล์สื่อ">
              <THead>
                <tr>
                  <Th>รูป</Th>
                  <Th>ชื่อไฟล์</Th>
                  <Th numeric>ขนาด</Th>
                  <Th>สถานะ</Th>
                  <Th>อัปโหลดโดย</Th>
                  <Th className="text-right">จัดการ</Th>
                </tr>
              </THead>
              <TBody>
                {data.items.map((m) => (
                  <Tr key={m.id}>
                    <Td>
                      {m.status === "active" ? (
                        // eslint-disable-next-line @next/next/no-img-element -- signed MinIO URL behind a redirect
                        <img src={m.url} alt="" loading="lazy" className="size-12 rounded-tag border border-line bg-raised object-cover" />
                      ) : (
                        <span className="block size-12 rounded-tag border border-dashed border-line" aria-hidden />
                      )}
                    </Td>
                    <Td className="min-w-48">
                      <p className="font-mono text-xs break-all">{m.name}</p>
                      <p className="text-xs text-ink-2">{formatDateTime(m.createdAt)}</p>
                    </Td>
                    <Td numeric className="whitespace-nowrap">{formatSize(m.size)}</Td>
                    <Td><StatusBadge status={m.status} /></Td>
                    <Td className="whitespace-nowrap text-ink-2">{m.owner?.name || m.owner?.username || "-"}</Td>
                    <Td className="text-right whitespace-nowrap">
                      {m.status === "active" && <CopyUrl path={m.url} />}
                      <StatusAction kind="media" id={m.id} name={m.name} status={m.status} />
                    </Td>
                  </Tr>
                ))}
              </TBody>
            </Table>
          )}
          <ListFooter total={data.total} page={data.page} pageSize={data.pageSize} hrefFor={(p) => pageHref("/admin/media", params, p)} />
        </Panel>
      </div>
    </>
  );
}
