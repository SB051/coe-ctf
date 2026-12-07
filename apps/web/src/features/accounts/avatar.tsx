import { cn } from "@/lib/cn";

/** Uploaded avatar, or the first letter of the name on a raised square. */
export function Avatar({ url, name, size = 80, className }: { url: string | null; name: string; size?: number; className?: string }) {
  const style = { width: size, height: size };
  if (url)
    // eslint-disable-next-line @next/next/no-img-element -- same-origin API image with a cache-buster query
    return <img src={url} alt="" width={size} height={size} style={style} className={cn("shrink-0 rounded-control border border-line object-cover", className)} />;
  return (
    <span
      aria-hidden
      style={{ ...style, fontSize: size * 0.42 }}
      className={cn("grid shrink-0 place-items-center rounded-control bg-raised font-semibold text-ink", className)}
    >
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}
