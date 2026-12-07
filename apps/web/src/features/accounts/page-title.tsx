import { ArrowLeft } from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";

export function PageTitle({ title, description, back = true }: { title: string; description?: string; back?: boolean }) {
  return (
    <div>
      {back && (
        <Link href="/profile" className="-ml-2 mb-2 inline-flex h-10 items-center gap-1.5 rounded-control px-2 text-label text-ink-2 transition-colors duration-120 ease-snap hover:text-ink">
          <ArrowLeft size={16} aria-hidden /> โปรไฟล์
        </Link>
      )}
      <h1 className="font-display text-3xl font-bold sm:text-4xl">{title}</h1>
      {description && <p className="mt-1 text-ink-2">{description}</p>}
    </div>
  );
}
