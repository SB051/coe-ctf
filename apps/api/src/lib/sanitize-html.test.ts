import { describe, expect, test } from "bun:test";
import { sanitizeHtml } from "./sanitize-html";

describe("sanitizeHtml: Quill 2 / Tiptap markup survives", () => {
  const keep = [
    `<h1>หัวข้อ</h1><h2 class="ql-align-center">ย่อย</h2><h3>สาม</h3>`,
    `<p>ข้อความ <strong>หนา</strong> <em>เอียง</em> <u>ขีดเส้นใต้</u> <s>ขีดฆ่า</s> <sub>1</sub><sup>2</sup></p>`,
    `<ol><li data-list="bullet"><span class="ql-ui"></span>หนึ่ง</li><li data-list="ordered">สอง</li></ol>`,
    `<ul><li>a</li></ul><ol start="3"><li>b</li></ol>`,
    `<pre class="ql-syntax" spellcheck="false">SELECT * FROM users WHERE id = 1 &lt; 2;</pre>`,
    `<pre><code>curl http://x/robots.txt</code></pre>`,
    `<div class="ql-code-block-container"><div class="ql-code-block" data-language="plain">print(1)</div></div>`,
    `<blockquote>quote</blockquote><p class="ql-indent-1">indent</p>`,
    `<span class="ql-formula" data-value="e=mc^2">e=mc^2</span>`,
    `<iframe class="ql-video" src="https://www.youtube.com/embed/dQw4w9WgXcQ" allowfullscreen="true" frameborder="0"></iframe>`,
  ];
  for (const html of keep) test(html.slice(0, 50), () => expect(sanitizeHtml(html)).toBe(html));

  test("images: course media, absolute and relative urls", () => {
    const src = "/api/course-media/0b6f2f8e-0000-4000-8000-000000000000";
    expect(sanitizeHtml(`<p><img src="${src}" alt="รูป" width="300"></p>`)).toBe(`<p><img src="${src}" alt="รูป" width="300" /></p>`);
    expect(sanitizeHtml(`<img src="https://example.com/a.png">`)).toBe(`<img src="https://example.com/a.png" />`);
  });

  test("links always open in a new tab with rel", () => {
    expect(sanitizeHtml(`<a href="https://x.y" target="_self">x</a>`)).toBe(
      `<a href="https://x.y" target="_blank" rel="noopener noreferrer nofollow">x</a>`,
    );
    expect(sanitizeHtml(`<a href="mailto:a@b.c">m</a>`)).toContain(`href="mailto:a@b.c"`);
    expect(sanitizeHtml(`<a href="/course">in</a>`)).toContain(`href="/course"`);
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
    [`<img src="javascript:alert(1)">`, ``],
    [`<img src="data:text/html,<b>">`, ``],
    [`<img src="/a.png" onerror="alert(1)">`, `<img src="/a.png" />`],
    [`<a href="javascript:alert(1)">x</a>`, `<a target="_blank" rel="noopener noreferrer nofollow">x</a>`],
    [`<a href="jav&#x61;script:alert(1)">x</a>`, `<a target="_blank" rel="noopener noreferrer nofollow">x</a>`],
    [`<a href=" JaVaScRiPt:alert(1)">x</a>`, `<a target="_blank" rel="noopener noreferrer nofollow">x</a>`],
    [`<a href=" data:text/html,<script>">x</a>`, `<a target="_blank" rel="noopener noreferrer nofollow">x</a>`],
    [`<a href="//evil.example/x">x</a>`, `<a target="_blank" rel="noopener noreferrer nofollow">x</a>`],
    [`<textarea><img src=x onerror=alert(1)></textarea>`, ``],
    [`<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>`, ``],
    [`<math><mi>x</mi></math>`, ``],
    [`<iframe src="https://evil.example/embed/x"></iframe>`, ``],
    [
      `<iframe srcdoc="<script>alert(1)</script>" src="https://www.youtube.com/embed/x"></iframe>`,
      `<iframe src="https://www.youtube.com/embed/x"></iframe>`,
    ],
    [`<style>body{}</style><link rel=stylesheet href=x><meta http-equiv=refresh>`, ``],
    [`<form action=x><input name=a><button>b</button></form>`, ``],
    [`<p class="evil ql-align-right">x</p>`, `<p class="ql-align-right">x</p>`],
    [`<font color="red">keep text</font>`, `keep text`],
    [`<custom-el>kept text</custom-el>`, `kept text`],
    [`<p>a<!-- <img src=x onerror=1> --></p>`, `<p>a</p>`],
  ];
  for (const [input, out] of cases) test(input.slice(0, 50), () => expect(sanitizeHtml(input)).toBe(out));

  test("noscript payload never becomes a live tag", () => {
    expect(sanitizeHtml(`<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>`)).not.toMatch(/onerror|<img/);
  });
});
