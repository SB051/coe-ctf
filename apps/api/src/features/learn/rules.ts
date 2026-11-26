/** Pure rules for the learn slice: level math, streak, answer check, rich-content sanitizer. */

export type LevelInfo = {
  exp: number;
  level: number;
  maxLevel: number;
  isMax: boolean;
  /** EXP gained inside the current level, and the EXP span of that level (0 at max level). */
  current: number;
  span: number;
  /** 0..100, never above 100 (legacy B11 could show 300%). */
  percentage: number;
};

/**
 * Level from cumulative thresholds `{ "1": 100, "2": 200, ... }` (EXP needed to REACH level N).
 * Keys are sorted numerically (legacy relied on dict order, B12). No table -> level 0, bar 0/100.
 */
export function levelFor(exp: number, table: unknown): LevelInfo {
  const steps = Object.entries(table && typeof table === "object" ? (table as Record<string, unknown>) : {})
    .map(([k, v]) => [Number(k), Number(v)] as const)
    .filter(([k, v]) => Number.isInteger(k) && k > 0 && Number.isFinite(v))
    .sort((a, b) => a[0] - b[0]);
  if (steps.length === 0) return { exp, level: 0, maxLevel: 0, isMax: false, current: 0, span: 100, percentage: 0 };

  let level = 0;
  let floor = 0;
  for (const [l, need] of steps) {
    if (exp < need) {
      const span = need - floor;
      const current = exp - floor;
      return { exp, level, maxLevel: steps.at(-1)![0], isMax: false, current, span, percentage: Math.min(100, Math.floor((current / span) * 100)) };
    }
    level = l;
    floor = need;
  }
  return { exp, level, maxLevel: level, isMax: true, current: exp - floor, span: 0, percentage: 100 };
}

/** YYYY-MM-DD of `d` in Asia/Bangkok. */
export const bangkokDay = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Bangkok" });

const prevDay = (day: string) => {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** Consecutive active days ending today, or ending yesterday if today has no activity yet. */
export function streakFrom(days: Iterable<string>, today: string): number {
  const set = new Set(days);
  let day = set.has(today) ? today : prevDay(today);
  let n = 0;
  while (set.has(day)) {
    n++;
    day = prevDay(day);
  }
  return n;
}

/** Course answers: the submitted text is trimmed, then compared exactly (case-sensitive, no flag{} wrapper). */
export const isCorrectAnswer = (submitted: string, expected: string) => submitted.trim() === expected.trim();

// ---- Rich content sanitizer (legacy Quill HTML, B17) ----

const DROP_WITH_CONTENT = new Set([
  "script", "style", "iframe", "frame", "frameset", "object", "embed", "applet", "noscript", "noembed", "template",
  "svg", "math", "form", "input", "textarea", "select", "button", "option", "link", "meta", "base", "title", "head",
  "audio", "video", "source", "track", "canvas", "xmp", "plaintext", "noframes", "portal",
]);
const ALLOWED: Record<string, string[]> = {
  p: [], br: [], hr: [], span: [], div: [], strong: [], b: [], em: [], i: [], u: [], s: [], strike: [], del: [], ins: [],
  sub: [], sup: [], mark: [], small: [], code: [], pre: ["spellcheck"], blockquote: [], kbd: [],
  h1: [], h2: [], h3: [], h4: [], h5: [], h6: [],
  ul: [], ol: ["start"], li: ["data-list"],
  a: ["href", "title"], img: ["src", "alt", "title", "width", "height"],
  table: [], thead: [], tbody: [], tr: [], th: ["colspan", "rowspan"], td: ["colspan", "rowspan"],
};
const GLOBAL_ATTRS = ["class"];
// Values may be raw (not entity-decoded): an allowlisted scheme prefix is safe whatever follows, and a
// relative URL may not contain ":" or "&" before its first "/?#" (blocks `java&#115;cript:`).
const SAFE_URL = /^(https?:\/\/|mailto:|#|\/(?![/\\])|[^:/?#&]+(?:[/?#]|$))/i;

/** Allowlist sanitizer built on Bun's HTMLRewriter (lol-html). Run before handing course HTML to a browser. */
export function sanitizeHtml(html: string): string {
  return new HTMLRewriter()
    .on("*", {
      element(el) {
        const tag = el.tagName.toLowerCase();
        if (DROP_WITH_CONTENT.has(tag)) return void el.remove();
        const allowed = ALLOWED[tag];
        if (!allowed) return void el.removeAndKeepContent();
        for (const [name] of [...el.attributes]) {
          if (!allowed.includes(name) && !GLOBAL_ATTRS.includes(name)) el.removeAttribute(name);
        }
        const cls = el.getAttribute("class");
        if (cls !== null) {
          const keep = cls.split(/\s+/).filter((c) => /^ql-[\w-]+$/.test(c)).join(" ");
          if (keep) el.setAttribute("class", keep);
          else el.removeAttribute("class");
        }
        for (const attr of ["href", "src"]) {
          const v = el.getAttribute(attr);
          if (v !== null && !SAFE_URL.test(v.trim())) el.removeAttribute(attr);
        }
        if (tag === "a") {
          el.setAttribute("rel", "noopener noreferrer nofollow");
          el.setAttribute("target", "_blank");
        }
      },
    })
    .onDocument({ comments: (c) => void c.remove(), doctype: () => {} })
    .transform(html);
}
