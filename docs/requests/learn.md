# Foundation requests from the learn slice

1. `apps/api` (Elysia 1.4.32): `t.Integer`/`t.Numeric` path params work through `app.handle` (tests) but fail
   under the real `Bun.serve` server (`TypeError: Attempting to change configurable attribute of unconfigurable
   property` in `prepareDefaultInput`, 400/500). Every slice will hit this and tests will not catch it.
   Workaround used here: `t.String({ pattern: "^[1-9][0-9]{0,3}$" })` + `Number()` in the handler.
   Ask: document it in CONVENTIONS.md section 3, or pin/patch Elysia.
2. `packages/db/prisma/schema/courses.prisma`: `CourseContent.content` doc comment says "Markdown body"; the spec
   says it is Quill HTML. Change the comment to "Quill HTML; sanitize before rendering (learn slice sanitizeHtml)".
3. `apps/web/src/app/(app)/home/page.tsx`: the "เลเวลคอร์สเรียน" panel is sample data. Real data is
   `GET /api/courses/me` (`{ exp, level, isMax, current, span, percentage, streak }`); the learn slice
   `LevelStrip` component in `features/learn/ui.tsx` can be dropped in.
4. Nav item `/leaderboard` (อันดับ) has no owner page yet; the course leaderboard (spec section 9) was not in
   the learn brief.

No dependency was added: the HTML sanitizer uses Bun's built-in `HTMLRewriter`.
