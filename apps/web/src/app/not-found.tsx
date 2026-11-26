import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <EmptyState title="ไม่พบหน้านี้" description="ลิงก์อาจผิดหรือหน้านี้ถูกย้ายไปแล้ว" action={<ButtonLink href="/">กลับหน้าแรก</ButtonLink>} />
    </main>
  );
}
