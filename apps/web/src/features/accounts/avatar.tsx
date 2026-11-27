import { cn } from "@/lib/cn";

/** Uploaded avatar, or the first letter of the name on the instrument bezel. */
export function Avatar({ url, name, size = 80, className }: { url: string | null; name: string; size?: number; className?: string }) {
  const style = { width: size, height: size };
  if (url)
    // eslint-disable-next-line @next/next/no-img-element -- same-origin API image with a cache-buster query
    return <img src={url} alt="" width={size} height={size} style={style} className={cn("shrink-0 rounded-panel border border-line object-cover", className)} />;
  return (
    <span
      aria-hidden
      style={{ ...style, fontSize: size * 0.42 }}
      className={cn("grid shrink-0 place-items-center rounded-panel bg-bezel font-display font-bold text-signal", className)}
    >
      {(name.trim()[0] ?? "?").toUpperCase()}
    </span>
  );
}
