import { notFound, redirect } from "next/navigation";
import { serverApi } from "@/lib/api-server";

/** "Continue": resume at the saved page (clamped by the API), or the detail page if not enrolled. */
export default async function ResumePage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params;
  const { api } = await serverApi();
  const { data } = await api.courses({ id: courseId }).get();
  if (!data) notFound();
  redirect(data.enrolled && data.resumePage ? `/courses/${courseId}/pages/${data.resumePage}` : `/courses/${courseId}`);
}
