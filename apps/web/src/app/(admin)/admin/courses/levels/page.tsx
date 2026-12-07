import type { Metadata } from "next";
import { AdminPageHeader } from "@/components/shells/admin-shell";
import { Panel } from "@/components/ui";
import { LevelEditor } from "@/features/admin-courses/level-editor";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "ระดับและ EXP" };

export default async function LevelConfigPage() {
  const { api } = await serverApi();
  const { data, error } = await api.admin.courses["level-config"].get();
  if (error) throw new Error("โหลดตารางระดับไม่สำเร็จ");
  return (
    <>
      <AdminPageHeader
        back={{ href: "/admin/courses", label: "คอร์สเรียน" }}
       
        title="ระดับและ EXP"
        description="ผู้เรียนเริ่มที่ระดับ 0 และขึ้นระดับเมื่อ EXP สะสมถึงค่าที่กำหนด ค่าของแต่ละระดับต้องมากกว่าระดับก่อนหน้า"
      />
      <Panel flush className="max-w-2xl">
        <LevelEditor initial={data.thresholds} />
      </Panel>
    </>
  );
}
