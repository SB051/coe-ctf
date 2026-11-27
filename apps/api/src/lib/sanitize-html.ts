import sanitize from "sanitize-html";

/**
 * The one HTML allowlist for course content (Tiptap output today, Quill 2 HTML from legacy).
 * Run on save (admin-courses) and again on render (learn), so rows written before a rule change
 * or by the data migration are still cleaned before they reach a browser.
 */
const options: sanitize.IOptions = {
  allowedTags: [
    "p", "br", "hr", "h1", "h2", "h3", "h4", "h5", "h6", "span", "div",
    "strong", "b", "em", "i", "u", "s", "strike", "del", "ins", "sub", "sup", "mark", "small", "kbd",
    "blockquote", "pre", "code", "ul", "ol", "li", "a", "img",
    "table", "thead", "tbody", "tr", "th", "td", "iframe",
  ],
  allowedAttributes: {
    "*": ["class"],
    a: ["href", "title", "target", "rel"], // target/rel are forced below
    img: ["src", "alt", "title", "width", "height"],
    ol: ["start"],
    li: ["data-list"],
    pre: ["spellcheck"],
    span: ["data-value"],
    div: ["data-language"],
    th: ["colspan", "rowspan"],
    td: ["colspan", "rowspan"],
    iframe: ["src", "allowfullscreen", "frameborder"],
  },
  // Only Quill's own classes (ql-align-center, ql-indent-1, ql-syntax, ql-code-block...) survive.
  allowedClasses: { "*": [/^ql-[\w-]+$/] },
  allowedSchemes: ["http", "https", "mailto"],
  allowedSchemesByTag: { img: ["http", "https"] },
  allowProtocolRelative: false,
  // Video embeds from YouTube only.
  allowedIframeHostnames: ["www.youtube.com", "youtube.com", "www.youtube-nocookie.com", "youtube-nocookie.com"],
  allowIframeRelativeUrls: false,
  // Dropped together with their text: unwrapping these would turn inert text back into markup.
  nonTextTags: [
    "script", "style", "textarea", "option", "select", "noscript", "title", "xmp", "noembed", "noframes",
    "plaintext", "template", "svg", "math", "button", "head", "object", "embed", "applet",
  ],
  transformTags: {
    a: sanitize.simpleTransform("a", { target: "_blank", rel: "noopener noreferrer nofollow" }),
  },
  // An image or embed whose src was rejected is useless; drop it.
  exclusiveFilter: (frame) => (frame.tag === "img" || frame.tag === "iframe") && !frame.attribs.src,
};

export function sanitizeHtml(html: string): string {
  return sanitize(html, options);
}
