import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import { PublicShell } from "@/components/shells/public-shell";
import { ButtonLink } from "@/components/ui/button";
import { getSession } from "@/lib/session";

export default async function NotFound() {
  return (
    <PublicShell user={await getSession()}>
      <div className="flex justify-center py-12">
        <div className="flex max-w-[560px] flex-col items-center gap-3 text-center">
          <span aria-hidden className="font-display text-[120px] leading-none font-bold text-accent tabular-nums">
            404
          </span>
          <h1 className="mt-2 font-display text-3xl font-bold">ไม่พบหน้านี้</h1>
          <p className="text-md text-ink-2">ลิงก์อาจพิมพ์ผิด หรือหน้านี้ถูกย้ายแล้ว ถ้าหาโจทย์อยู่ ลองเข้าจากหน้าการแข่งขัน</p>
          <div className="flex flex-wrap justify-center gap-2 pt-3">
            <ButtonLink href="/">
              <ArrowLeft size={20} aria-hidden />
              กลับหน้าแรก
            </ButtonLink>
            <ButtonLink href="/events" variant="secondary">
              ดูการแข่งขัน
            </ButtonLink>
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
