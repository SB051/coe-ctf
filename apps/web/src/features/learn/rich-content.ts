// Typography for sanitized Quill HTML. Scoped utilities instead of a global stylesheet (globals.css is foundation-owned).
export const richContentClass = [
  "max-w-prose break-words leading-relaxed",
  "[&_p]:my-3 [&_p:first-child]:mt-0",
  "[&_h1]:mt-6 [&_h1]:mb-2 [&_h1]:font-display [&_h1]:text-2xl [&_h1]:font-semibold",
  "[&_h2]:mt-6 [&_h2]:mb-2 [&_h2]:font-display [&_h2]:text-xl [&_h2]:font-semibold",
  "[&_h3]:mt-5 [&_h3]:mb-2 [&_h3]:font-display [&_h3]:text-lg [&_h3]:font-semibold",
  "[&_a]:text-accent [&_a]:underline",
  "[&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1",
  // Quill 2 writes bullets as <ol><li data-list="bullet">
  "[&_li[data-list=bullet]]:list-[disc]",
  "[&_blockquote]:my-4 [&_blockquote]:border-l-2 [&_blockquote]:border-line-strong [&_blockquote]:pl-4 [&_blockquote]:text-ink-2",
  "[&_code]:rounded-tag [&_code]:bg-raised [&_code]:px-1 [&_code]:font-mono [&_code]:text-sm",
  "[&_pre]:my-4 [&_pre]:overflow-x-auto [&_pre]:rounded-control [&_pre]:border [&_pre]:border-line [&_pre]:bg-raised [&_pre]:p-4 [&_pre]:font-mono [&_pre]:text-sm [&_pre]:text-ink",
  "[&_img]:my-4 [&_img]:h-auto [&_img]:max-w-full [&_img]:rounded-control [&_img]:border [&_img]:border-line",
  "[&_table]:my-4 [&_table]:block [&_table]:overflow-x-auto [&_td]:border [&_td]:border-line [&_td]:px-2 [&_td]:py-1 [&_th]:border [&_th]:border-line [&_th]:px-2 [&_th]:py-1",
  "[&_.ql-align-center]:text-center [&_.ql-align-right]:text-right [&_.ql-indent-1]:pl-8 [&_.ql-indent-2]:pl-16",
  "[&_.ql-ui]:hidden",
].join(" ");
