import { ImageSquare } from "@phosphor-icons/react/dist/ssr";
import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { EmptyState, Panel } from "@/components/ui";
import { FilterBar, ListFooter, ListStack, RowActions, StatusBadge } from "@/features/admin-content/list-parts";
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
      <ListStack>
        <MediaUpload />
        <FilterBar action="/admin/media" search={{ name: "search", value: params.search, placeholder: "ค้นหาด้วยชื่อไฟล์" }} status={status} />
        {data.items.length === 0 ? (
          <Panel>
            <EmptyState icon={ImageSquare} title="ไม่พบไฟล์สื่อ" description="ลองเปลี่ยนคำค้นหรือสถานะ หรืออัปโหลดรูปภาพจากช่องด้านบน" />
          </Panel>
        ) : (
          <ul aria-label="รายการไฟล์สื่อ" className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,11rem),1fr))] gap-3">
            {data.items.map((m) => (
              <li key={m.id} className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-line bg-surface p-2.5">
                {m.status === "active" ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed MinIO URL behind a redirect
                  <img src={m.url} alt="" loading="lazy" className="h-24 w-full rounded-lg bg-raised object-cover" />
                ) : (
                  <span aria-hidden className="grid h-24 place-items-center rounded-lg border border-dashed border-line-strong text-ink-2">
                    <ImageSquare size={28} />
                  </span>
                )}
                <div className="min-w-0 px-0.5">
                  <p className="truncate font-mono text-sm" title={m.name}>{m.name}</p>
                  <p className="flex justify-between gap-2 text-xs text-ink-2 tabular-nums">
                    <span className="truncate">{formatDateTime(m.createdAt)}</span>
                    <span className="shrink-0">{formatSize(m.size)}</span>
                  </p>
                  <p className="truncate text-xs text-ink-2">โดย {m.owner?.name || m.owner?.username || "-"}</p>
                </div>
                <div className="mt-auto flex items-center justify-end gap-1">
                  {m.status !== "active" && <span className="mr-auto"><StatusBadge status={m.status} /></span>}
                  <RowActions>
                    {m.status === "active" && <CopyUrl path={m.url} name={m.name} />}
                    <StatusAction kind="media" id={m.id} name={m.name} status={m.status} />
                  </RowActions>
                </div>
              </li>
            ))}
          </ul>
        )}
        <ListFooter total={data.total} page={data.page} pageSize={data.pageSize} hrefFor={(p) => pageHref("/admin/media", params, p)} />
      </ListStack>
    </>
  );
}
