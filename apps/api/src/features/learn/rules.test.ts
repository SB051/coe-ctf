import { describe, expect, test } from "bun:test";
import { isCorrectAnswer, levelFor, sanitizeHtml, streakFrom } from "./rules";

const table = { "1": 100, "2": 200, "3": 300, "4": 400, "5": 500 };

describe("levelFor (seeded cumulative table)", () => {
  test("T25 0 EXP -> level 0, 0/100", () => {
    expect(levelFor(0, table)).toMatchObject({ level: 0, current: 0, span: 100, percentage: 0, isMax: false });
  });
  test("T26 150 EXP -> level 1, 50/100", () => {
    expect(levelFor(150, table)).toMatchObject({ level: 1, current: 50, span: 100, percentage: 50 });
  });
  test("T27 499 EXP -> level 4, 99/100", () => {
    expect(levelFor(499, table)).toMatchObject({ level: 4, current: 99, span: 100, percentage: 99 });
  });
  test("T28 500 and 800 EXP -> max level, bar capped at 100", () => {
    expect(levelFor(500, table)).toMatchObject({ level: 5, isMax: true, percentage: 100 });
    expect(levelFor(800, table)).toMatchObject({ level: 5, isMax: true, percentage: 100 });
  });
  test("T29 no config -> level 0, 0/100, EXP kept", () => {
    expect(levelFor(250, null)).toMatchObject({ exp: 250, level: 0, current: 0, span: 100, percentage: 0 });
  });
  test("B12 key order does not matter; thresholds are read from the table", () => {
    expect(levelFor(150, { "3": 900, "1": 50, "2": 300 })).toMatchObject({ level: 1, current: 100, span: 250, percentage: 40 });
  });
});

describe("streakFrom (Bangkok days)", () => {
  test("T31 today, yesterday, 2 days ago -> 3", () => {
    expect(streakFrom(["2026-11-26", "2026-11-25", "2026-11-24", "2026-11-22"], "2026-11-26")).toBe(3);
  });
  test("T32 nothing today, yesterday and day before -> 2", () => {
    expect(streakFrom(["2026-11-25", "2026-11-24"], "2026-11-26")).toBe(2);
  });
  test("T33 nothing today or yesterday -> 0", () => {
    expect(streakFrom(["2026-11-24"], "2026-11-26")).toBe(0);
  });
  test("crosses month boundary", () => {
    expect(streakFrom(["2026-12-01", "2026-11-30"], "2026-12-01")).toBe(2);
  });
});

test("answers are trimmed then compared exactly", () => {
  expect(isCorrectAnswer(" abc ", "abc")).toBe(true);
  expect(isCorrectAnswer("ABC", "abc")).toBe(false);
  expect(isCorrectAnswer("flag{abc}", "abc")).toBe(false);
});

describe("sanitizeHtml", () => {
  test("keeps Quill formatting", () => {
    const html = '<h2>หัวข้อ</h2><p class="ql-align-center"><strong>ตัวหนา</strong> <a href="https://psu.ac.th">ลิงก์</a></p><ol><li data-list="bullet">a</li></ol><pre class="ql-syntax" spellcheck="false">x</pre><img src="/media/1/download/a.png" alt="a">';
    const out = sanitizeHtml(html);
    expect(out).toContain('<h2>หัวข้อ</h2>');
    expect(out).toContain('class="ql-align-center"');
    expect(out).toContain('<li data-list="bullet">');
    expect(out).toContain('href="https://psu.ac.th"');
    expect(out).toContain('rel="noopener noreferrer nofollow"');
    expect(out).toContain('src="/media/1/download/a.png"');
  });
  test("drops scripts, handlers, dangerous urls and unknown tags", () => {
    const html =
      '<p onclick="x()" style="color:red" class="evil ql-indent-1">t</p><script>alert(1)</script><style>p{}</style>' +
      '<a href="javascript:alert(1)">j</a><a href="java&#115;cript:alert(1)">k</a><a href=" JaVaScRiPt:alert(1)">l</a>' +
      '<img src=x onerror=alert(1)><img src="data:text/html,<b>"><iframe src="https://x"></iframe><svg><script>1</script></svg>' +
      "<custom-el>kept text</custom-el><!-- c --><form><input></form>";
    const out = sanitizeHtml(html);
    expect(out).not.toMatch(/script|onclick|onerror|style=|iframe|svg|javascript|data:|<!--|<form|<input|custom-el|evil/i);
    expect(out).toContain('class="ql-indent-1"');
    expect(out).toContain("kept text");
    expect(out).toContain("<img src=x>");
  });
});
