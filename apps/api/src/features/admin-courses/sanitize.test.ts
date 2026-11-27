import { describe, expect, test } from "bun:test";
import { sanitizeHtml } from "./sanitize";
import { checkOrder, detectImageType, thresholdsFromTable, validateThresholds } from "./service";

describe("sanitizeHtml: typical Quill 2 / Tiptap markup survives", () => {
  const keep = [
    `<h1>หัวข้อ</h1><h2 class="ql-align-center">ย่อย</h2><h3>สาม</h3>`,
    `<p>ข้อความ <strong>หนา</strong> <em>เอียง</em> <u>ขีดเส้นใต้</u> <s>ขีดฆ่า</s> <sub>1</sub><sup>2</sup></p>`,
    `<ol><li data-list="bullet"><span class="ql-ui"></span>หนึ่ง</li><li data-list="ordered">สอง</li></ol>`,
    `<ul><li>a</li></ul><ol start="3"><li>b</li></ol>`,
    `<pre class="ql-syntax" spellcheck="false">SELECT * FROM users WHERE id = 1 &lt; 2;</pre>`,
    `<pre><code>curl http://x/robots.txt</code></pre>`,
    `<div class="ql-code-block-container"><div class="ql-code-block" data-language="plain">print(1)</div></div>`,
    `<blockquote>quote</blockquote><p class="ql-indent-1">indent</p>`,
    `<p><img src="/api/course-media/0b6f2f8e-0000-4000-8000-000000000000" alt="รูป" width="300"></p>`,
    `<p><img src="https://example.com/a.png"></p>`,
    `<p><a href="https://owasp.org">OWASP</a> <a href="/course">in</a> <a href="mailto:a@b.c">mail</a></p>`,
    `<iframe class="ql-video" src="https://www.youtube.com/embed/dQw4w9WgXcQ" allowfullscreen="true" frameborder="0"></iframe>`,
    `<span class="ql-formula" data-value="e=mc^2">e=mc^2</span>`,
  ];
  for (const html of keep) test(html.slice(0, 50), () => expect(sanitizeHtml(html)).toBe(html));

  test("links with target get forced rel", () => {
    expect(sanitizeHtml(`<a href="https://x.y" target="_self">x</a>`)).toBe(`<a href="https://x.y" target="_blank" rel="noopener noreferrer">x</a>`);
  });
  test("Quill select UI in code blocks is dropped", () => {
    expect(sanitizeHtml(`<div class="ql-code-block-container"><select class="ql-ui"><option>plain</option></select>x</div>`)).toBe(
      `<div class="ql-code-block-container">x</div>`,
    );
  });
});

describe("sanitizeHtml: XSS is removed", () => {
  const cases: Array<[string, string]> = [
    [`<p>a<script>alert(1)</script></p>`, `<p>a</p>`],
    [`<p onclick="x()" style="color:red">a</p>`, `<p>a</p>`],
    [`<img src=x onerror=alert(1)>`, ``],
    [`<img src="javascript:alert(1)">`, ``],
    [`<img src="/a.png" onerror="alert(1)">`, `<img src="/a.png">`],
    [`<a href="javascript:alert(1)">x</a>`, `<a>x</a>`],
    [`<a href="jav&#x61;script:alert(1)">x</a>`, `<a>x</a>`],
    [`<a href=" data:text/html,<script>">x</a>`, `<a>x</a>`],
    [`<textarea><img src=x onerror=alert(1)></textarea>`, ``],
    // noscript is raw text to the parser: the payload stays inert text, the stray end tag is ignored.
    [`<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>`, `"></noscript>`],
    [`<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>`, ``],
    [`<math><mi>x</mi></math>`, ``],
    [`<iframe src="https://evil.example/embed/x"></iframe>`, ``],
    [`<iframe srcdoc="<script>alert(1)</script>" src="https://www.youtube.com/embed/x"></iframe>`, `<iframe src="https://www.youtube.com/embed/x"></iframe>`],
    [`<style>body{}</style><link rel=stylesheet href=x><meta http-equiv=refresh>`, ``],
    [`<form action=x><input name=a><button>b</button></form>`, ``],
    [`<p class="evil ql-align-right">x</p>`, `<p class="ql-align-right">x</p>`],
    [`<font color="red">keep text</font>`, `keep text`],
    [`<p>a<!-- <img src=x onerror=1> --></p>`, `<p>a</p>`],
  ];
  for (const [input, out] of cases) test(input.slice(0, 50), () => expect(sanitizeHtml(input)).toBe(out));
});

describe("service helpers", () => {
  test("detectImageType by magic bytes", () => {
    expect(detectImageType(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0]))).toBe("image/png");
    expect(detectImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectImageType(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(detectImageType(new TextEncoder().encode("GIF89a......"))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
  });
  test("checkOrder needs the exact same id set", () => {
    expect(() => checkOrder(["a", "b"], ["b", "a"])).not.toThrow();
    expect(() => checkOrder(["a", "b"], ["a"])).toThrow();
    expect(() => checkOrder(["a", "b"], ["a", "a"])).toThrow();
    expect(() => checkOrder(["a", "b"], ["a", "c"])).toThrow();
  });
  test("level thresholds must strictly increase", () => {
    expect(validateThresholds([100, 200, 300])).toEqual({ "1": 100, "2": 200, "3": 300 });
    expect(() => validateThresholds([])).toThrow();
    expect(() => validateThresholds([100, 100])).toThrow();
    expect(() => validateThresholds([200, 100])).toThrow();
    expect(() => validateThresholds([0, 100])).toThrow();
    expect(() => validateThresholds([1.5])).toThrow();
  });
  test("thresholds read in numeric level order, not key order", () => {
    expect(thresholdsFromTable({ "10": 1000, "2": 200, "1": 100 })).toEqual([100, 200, 1000]);
    expect(thresholdsFromTable(null)).toEqual([]);
  });
});
