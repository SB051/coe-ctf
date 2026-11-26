# Foundation requests from the admin-courses slice

## 1. Tiptap for the course rich-text editor
`apps/web/package.json`: add `@tiptap/react`, `@tiptap/pm`, `@tiptap/starter-kit`, `@tiptap/extension-image`,
`@tiptap/extension-link` (exact versions, at least 2 weeks old).
Why: the brief asks for a maintained editor that outputs HTML. Until this lands,
`apps/web/src/features/admin-courses/rich-text-editor.tsx` is a contentEditable + `execCommand` stand-in
with the same props (`courseId`, `defaultValue`, `onChange`). Swapping it only touches that file.
The API sanitizes on save either way.

## 2. One shared HTML sanitizer (maintained library)
`apps/api/package.json`: add `sanitize-html` (+ `@types/sanitize-html`), or isomorphic DOMPurify.
Then move the allowlist into a shared module (for example `apps/api/src/lib/sanitize-html.ts`) used by
admin-courses (on save) and learn (on render).
Today `apps/api/src/features/admin-courses/sanitize.ts` is a hand-written allowlist on Bun's HTMLRewriter. Its
allowlist is at the top of that file, and `sanitize.test.ts` has the Quill and XSS cases to keep when merging.
Learn must allow `<img src="/api/course-media/<uuid>">`, because that is the URL this slice embeds.

## 3. Unique content positions
`packages/db/prisma/schema/courses.prisma` + migration: add the partial unique index
`ALTER TABLE course_contents ADD CONSTRAINT course_contents_position_uq EXCLUDE (course_id WITH =, position WITH =) WHERE (status = 'active') DEFERRABLE INITIALLY DEFERRED`.
It has to be deferrable, because the renumbering passes through duplicate positions inside the transaction.
A partial unique index cannot be deferred, which is why this is an EXCLUDE constraint.
Why: spec B18. Today the service keeps positions 1..n by locking the course row (`SELECT ... FOR UPDATE`)
around every create, delete and reorder, and renumbering in the same transaction. The index would let the database enforce it too.
Also fix the outdated schema comment "Markdown body for section pages": the body is HTML.

## 4. Course type name uniqueness
Optional: a case-insensitive unique index on `course_types (lower(name))`. The API checks this but can race.
