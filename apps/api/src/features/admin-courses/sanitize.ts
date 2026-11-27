/**
 * Allowlist HTML sanitizer for course section content (Tiptap output today, Quill 2 HTML from legacy).
 * Uses Bun's built-in HTMLRewriter (lol-html), so no dependency.
 *
 * - Allowed tags keep only allowed attributes; unknown tags are unwrapped (text kept).
 * - Raw-text / foreign / embedding tags are dropped with their content: unwrapping them would turn
 *   their text (e.g. `<textarea>&lt;img onerror&gt;`) back into live markup.
 * - URLs are checked by allowlisted prefix on the raw attribute value, so entity tricks
 *   (`jav&#x61;script:`) never match and are dropped.
 */

const DROP = [
  "script", "style", "textarea", "title", "xmp", "noembed", "noframes", "noscript", "plaintext",
  "template", "svg", "math", "object", "embed", "applet", "select", "option", "form", "input",
  "button", "link", "meta", "base", "frame", "frameset", "head",
];

const TAGS: Record<string, string[]> = {
  p: [], br: [], hr: [], h1: [], h2: [], h3: [], h4: [], h5: [], h6: [],
  strong: [], b: [], em: [], i: [], u: [], s: [], strike: [], sub: [], sup: [], mark: [],
  blockquote: [], pre: ["spellcheck"], code: [],
  ul: [], ol: ["start"], li: ["data-list"],
  a: ["href", "target"],
  img: ["src", "alt", "title", "width", "height"],
  span: ["data-value"], div: ["data-language"],
  table: [], thead: [], tbody: [], tr: [], th: ["colspan", "rowspan"], td: ["colspan", "rowspan"],
  iframe: ["src", "allowfullscreen", "frameborder"],
};
const GLOBAL = ["class"];

const SAFE_HREF = /^(https?:\/\/|mailto:|\/|#)/i;
const SAFE_SRC = /^(https?:\/\/|\/)/i;
const VIDEO_SRC = /^https:\/\/(www\.)?(youtube\.com|youtube-nocookie\.com)\/embed\/[\w-]+(\?[\w=&;-]*)?$/i;
// Only Quill's own classes (ql-align-center, ql-indent-1, ql-syntax, ql-code-block...) survive.
const QL_CLASS = /^ql-[\w-]+$/;

export function sanitizeHtml(html: string): string {
  const rw = new HTMLRewriter()
    .on("*", {
      element(el) {
        const tag = el.tagName.toLowerCase();
        if (DROP.includes(tag)) {
          el.remove();
          return;
        }
        const allowed = TAGS[tag];
        if (!allowed) {
          el.removeAndKeepContent();
          return;
        }
        for (const [name] of [...el.attributes]) {
          if (!allowed.includes(name) && !GLOBAL.includes(name)) el.removeAttribute(name);
        }
        const cls = el.getAttribute("class");
        if (cls !== null) {
          const kept = cls.split(/\s+/).filter((c) => QL_CLASS.test(c)).join(" ");
          if (kept) el.setAttribute("class", kept);
          else el.removeAttribute("class");
        }
        if (tag === "a") {
          const href = el.getAttribute("href")?.trim();
          if (href !== undefined && !SAFE_HREF.test(href)) el.removeAttribute("href");
          if (el.getAttribute("target") !== null) {
            el.setAttribute("target", "_blank");
            el.setAttribute("rel", "noopener noreferrer");
          }
        }
        if (tag === "img") {
          const src = el.getAttribute("src")?.trim() ?? "";
          if (!SAFE_SRC.test(src)) el.remove();
        }
        if (tag === "iframe") {
          if (!VIDEO_SRC.test(el.getAttribute("src")?.trim() ?? "")) el.remove();
        }
      },
    })
    .onDocument({
      doctype(d) {
        d.remove();
      },
      comments(c) {
        c.remove();
      },
    });
  return rw.transform(html);
}
