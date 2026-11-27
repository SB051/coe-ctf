# Conventions for slice agents

You own one feature slice end to end: its API routes, service logic, tests and pages. You do not
own the shared foundation. Read `DESIGN.md` before writing UI.

## 1. Where your code goes

```
apps/api/src/features/<slice>/
  routes.ts        one Elysia plugin: export const <slice>Routes = new Elysia({ name: "feature:<slice>" })
  service.ts       business logic + Prisma queries (no Elysia types here; plain functions, easy to test)
  *.test.ts        bun test, calls app.handle(new Request(...)) or service functions
apps/web/src/features/<slice>/       client components, forms, hooks used only by this slice
apps/web/src/app/(public)/<route>/   pages anyone can see       (PublicShell)
apps/web/src/app/(app)/<route>/      signed-in player pages     (PlayerShell, requireUser)
apps/web/src/app/(admin)/admin/<route>/  admin pages            (AdminShell, role admin)
```

Route groups already enforce access in their layouts; still check permissions in the API, never
only in the page.

### Registering your API plugin (the one shared line you add)

In `apps/api/src/app.ts` add one import and one `.use()` inside the `/api` group:

```ts
import { playRoutes } from "./features/play/routes";
...
  .group("/api", (api) =>
    api
      .use(systemRoutes)
      .use(playRoutes),   // <- your line
  );
```

Merge conflicts on this file are expected and trivial; keep lines in alphabetical order by slice.
Your routes are relative to `/api` (`.get("/events")` serves `/api/events`). Prefix with your
domain (`/events`, `/courses`, `/admin/challenges`), never with `/auth` (Better Auth owns `/api/auth/*`).

### Feature plugin template

```ts
import { prisma, active } from "@coe-ctf/db";
import { Elysia, t } from "elysia";
import { notFound } from "../../lib/errors";
import { authPlugin } from "../../plugins/auth";
import { storagePlugin } from "../../plugins/storage";

export const categoriesRoutes = new Elysia({ name: "feature:categories", prefix: "/admin/categories" })
  .use(authPlugin)        // gives the { auth: true } and { role: [...] } route options
  .use(storagePlugin)     // only if you touch files: ctx.storage.put / signedUrl / delete
  .get("/", () => prisma.category.findMany({ where: active, orderBy: { name: "asc" } }), { role: ["admin"] })
  .post("/", ({ body, user }) => prisma.category.create({
      data: { name: body.name, createdById: user.id, updatedById: user.id },
    }),
    { role: ["admin"], body: t.Object({ name: t.String({ minLength: 1, maxLength: 50 }) }) });
```

## 2. Shared files you must NOT edit

| Path | Owner |
|---|---|
| `packages/db/prisma/schema/*.prisma`, `packages/db/prisma/migrations/**`, `packages/db/src/**`, `packages/db/prisma/seed.ts` | foundation |
| `apps/api/src/app.ts` (except your one `.use()` line + import), `env.ts`, `lib/**`, `plugins/**`, `features/system/**` | foundation |
| `apps/web/src/components/ui/**`, `components/shells/**`, `app/layout.tsx`, `app/globals.css`, route-group `layout.tsx` files, `lib/**`, `env.ts` | foundation |
| `DESIGN.md`, `CONVENTIONS.md`, `README.md`, root `package.json`, `tsconfig.base.json`, `docker-compose.yml`, `.env.example`, `apps/*/package.json`, `next.config.ts`, `eslint.config.mjs` | foundation |

**Need a change?** Do not patch around it. Write a request at the top of your final report:
`FOUNDATION REQUEST: <file> - <what> - <why> - <proposed diff>`. Examples: a new column, a new
UI component variant, a new env var, a new dependency. Until it lands, build against what exists
and mark the gap with `// shortcut: waiting on FOUNDATION REQUEST <x>`.

Exception: `apps/web/src/features/accounts/auth-forms.tsx` was written by the foundation as a
minimal login/register; the accounts slice owns it from now on.

## 3. API contract

- **Validation**: every `body`, `query`, `params` uses Elysia `t` (TypeBox). Validation failures
  become `422 { error: { code: "VALIDATION", message, details } }` automatically.
- **Success**: return the data itself (object or array). No `{ data: ... }` envelope.
  Lists that paginate return `{ items, total, page, pageSize }`; query params `page` (1-based) and
  `pageSize` (default 20, max 100).
- **Errors**: `throw new ApiError(status, "CODE", "ข้อความภาษาไทย")` or the helpers
  `notFound("โจทย์")`, `forbidden()`, `conflict("CODE", "...")` from `apps/api/src/lib/errors.ts`.
  Body is always `{ error: { code, message, details? } }`. `code` is stable SCREAMING_SNAKE for
  the UI to branch on; `message` is user-facing Thai (see section 6).
- **Path/query numbers**: do not use `t.Integer` / `t.Numeric` for path params. Elysia 1.4.32
  coerces them fine under `app.handle` (tests) but fails under the real `Bun.serve` server
  (`TypeError: Attempting to change configurable attribute of unconfigurable property` in
  `prepareDefaultInput`, 400/500), so tests will not catch it. Use
  `t.String({ pattern: "^[1-9][0-9]{0,3}$" })` and `Number()` in the handler. Recheck when upgrading Elysia.
- **Auth**: `{ auth: true }` = any signed-in user (legacy `@login_required`);
  `{ role: ["admin"] }` = global role (legacy `@acl.roles_required("admin")`). Both inject `user`
  (`{ id, name, email, username, roles }`). Role names: `admin`, `staff`, `user` (legacy values;
  `staff` comes from PSU OAuth and currently grants nothing extra). Per-event roles
  (`EventRole`: competitor / contributor) and "admin bypasses the event window" rules are checked
  inside your service. A contributor of an event never competes in it (join, team create/join
  return `CONTRIBUTOR_CANNOT_COMPETE`, `contributorCannotCompete()` in `lib/errors.ts`). Users whose
  status is not `active` are rejected by the auth macro on every request, not only at sign-in.
- **Shared helpers**: flag/answer checks go through `lib/answers.ts` (trims the submission, constant
  time); course HTML goes through `lib/sanitize-html.ts` (sanitize-html allowlist) on save and on render.
- **Files**: never store blobs. `storageKey(area, ownerId, filename)` -> `storage.put(key, file, type)`
  -> save the key in a `*_key` column. Serve with `storage.signedUrl(key, { downloadName })`
  (5 min). Upload bodies use `t.File()`.
- **Web side**: server components call `const { api } = await serverApi()` (`@/lib/api-server`);
  client components use `api` from `@/lib/api`. Both are typed Eden clients:
  `const { data, error } = await api.events.get()`. Get the user with `getSession()`,
  `requireUser()`, `requireRole(["admin"])` from `@/lib/session`.

## 4. Database rules

- **Soft delete**: content tables have `status` (`active` | `deleted`). Never `DELETE`; call
  `softDelete(prisma.x, id, user.id)` and filter reads with `where: { ...active }`. Real deletes only:
  `team_members` (leaving a team), auth tables, and the admin score-transaction correction.
- **Ledger corrections**: the admin ledger DELETE also inserts a `score_transaction_corrections`
  row (who, when, reason, full snapshot) in the same transaction.
- **Audit**: set `createdById` + `updatedById` on create and `updatedById` on update (the user from
  the macro). `createdAt`/`updatedAt` are automatic.
- **Ledger**: `score_transactions` is append-only. Scoreboard = `SUM(score)` grouped by `team_id`
  (team events) or `user_id` (solo). Submit flag: insert `status: "first_blood"`; on
  `isUniqueViolation(e, "score_tx_first_blood_uq")` insert `status: "success"` instead; on
  `score_tx_*_solve_uq` the solver already solved it (return the existing state, no new row).
  Hints: insert, and treat `score_tx_*_hint_uq` violation as "already unlocked".
- **Course progress**: insert `course_transactions` with `result: "success"`; a
  `course_tx_success_uq` violation means "already completed", never double EXP.
- **Teams**: `team_members` has `UNIQUE(event_id, user_id)`; joining a second team in the same
  event fails with P2002. Catch it and return `conflict("ALREADY_IN_TEAM", ...)`.
- **legacy_id**: never set it in feature code; it is for the data-migration slice only.

### Raw SQL the schema cannot express

These live only in the RAW SQL sections at the bottom of `packages/db/prisma/migrations/*_init/migration.sql`
and `*_integration/migration.sql`:
CHECK constraints on `event_challenges` scores (`first_blood_score >= 0`, `success_score >= 0`,
`hint_score <= 0`, `fail_score <= 0`), the type/status CHECK on `score_transactions`, the
partial unique indexes `score_tx_first_blood_uq`, `score_tx_{team,user}_{solve,hint}_uq`,
`course_tx_success_uq`, the expression indexes `users_display_name_lower_uq` (non-empty display
names, case-insensitive) and `course_types_name_lower_uq`, and the deferrable EXCLUDE constraint
`course_contents_position_uq` (one active content per position per course).

Every new migration (foundation-only) is created with `prisma migrate dev --create-only`, then
reviewed: if it contains `DROP INDEX "score_tx_..."`, `DROP INDEX "course_tx_..."`, `DROP INDEX "users_display_name_lower_uq"`,
`DROP INDEX "course_types_name_lower_uq"` or drops one of those constraints, delete those lines before applying. (Verified with Prisma 7.10.1: a no-op
schema diff produces an empty migration, so today Prisma leaves them alone. Keep checking.)

## 5. UI rules

- Use `@/components/ui` and nothing else for controls. Tokens only (`bg-surface`, `text-ink-2`,
  `border-line`, `bg-accent-fill`...), never raw hex. Light and dark mode come from the tokens; never
  add `dark:` variants or mode-specific colours in a page.
- Admin pages start with `<AdminPageHeader title actions />`. Content goes in `Panel`s; lists are
  `Table`s or divided rows, not grids of identical cards.
- Categories are never colour-coded: show them with `<CategoryLabel name />` (icon + name).
- Mono font only for machine strings (flags, answers, join codes, file keys).
- Thai headings: wrap phrases in `<span className="inline-block">` so lines break between phrases.
- Dates: `formatDateTime()` from `@/lib/format` (Thai, Buddhist year, Asia/Bangkok).

## 6. Thai copy rules

Full voice guide: `DESIGN.md` section 3. Short version: verb-first buttons (บันทึก, ส่งคำตอบ,
สร้างทีม), the toast repeats the verb (ส่งคำตอบแล้ว), errors say what is wrong and how to fix it,
no ขออภัย, no ครับ/ค่ะ in UI, keep player terms (flag, first blood, โจทย์, คำใบ้, ตารางคะแนน).

## 7. Testing

- `bun run test` at the root runs every package. Needs `docker compose up -d` + migrations + seed.
- API: `apps/api/src/features/<slice>/*.test.ts`. Use `app.handle(new Request("http://localhost/api/..."))`
  (see `features/system/system.test.ts` for sign-up/sign-in cookie helpers). Use unique names
  (`t${Date.now()}`) so tests can rerun on the same DB; never truncate shared tables.
  Required: every permission branch (401/403), every unique-violation path, scoring math.
- Web: keep pure logic in `features/<slice>/*.ts` and test it with `bun test`; no browser tests yet.
- Before you hand back: `bun run typecheck && bun run lint && bun run test && bun run --cwd apps/web build`.

## 8. Slice map (from the legacy code)

| Slice | Legacy sources to port | Notes |
|---|---|---|
| **accounts** (player) | `views/accounts.py` (profile, login, logout, setup_password, login/<name> + auth/<name> OAuth, edit_user, setup_user, avatar, change_password); `views/organizations.py` (information, change, logo_image); `templates/accounts/*`, `templates/organizations` refs; `forms/accounts.py`, `forms/organizations.py`; `web/oauth2.py` | Login/register/logout already exist (foundation). Port profile edit, avatar upload (storage area `avatars`), change password, choose organization, first-login "setup user" (unique display name). OAuth beyond Google (PSU, EngPSU, LINE) is an open question. |
| **admin-users** (new, missing from the brief) | `views/admin/accounts.py` (list with status filter, delete/recover, create/edit with roles, edit_user); `templates/admin/accounts/*` | User status active/suspended/unregistered, roles admin/staff/user. |
| **play** | `views/events.py` (event list, joiner, join with code, team create/edit, join/leave team, challenge board, submit_challenge); `views/api/event_challenge.py` (unlock/check hint); `views/challenges.py` download_file (challenge files for players); `views/dashboards.py` (event scoreboard + public `publish_dashboard`); `templates/events/*`, `templates/challenges/index.html`, `templates/dashboards/*`, `templates/components/{dialog_state,badges,modals}.html`; `forms/events.py` team form; `models/events.py` scoring methods | Public scoreboard page goes in `(public)`. Legacy team score used MAX/MIN tricks to hide duplicate rows; the new unique indexes make plain SUM correct. Leaving a team as the last member soft-deletes the team. |
| **learn** | `views/courses.py` (catalogue, detail, content pages, dashboard, leaderboard, enroll, submit_question, complete page, image); `views/api/courses.py` (question hint); `templates/courses/*`; `models/users.py` `get_course_progress`, `get_course_streak`; `models/config.py` LevelConfig | EXP = sum of `course_contents.exp` over successful course_transactions; level from `level_configs.level_exp_table`; streak = consecutive Bangkok days with any course transaction. Legacy hint API leaks any challenge's hint by id: only serve hints for question pages of courses the user is enrolled in. |
| **admin-content** | `views/admin/categories.py` + `views/categories.py` (duplicate); `views/admin/challenges.py` (list/search, create/edit, view_file_challenge, delete file, download); `views/challenges.py` create/edit (duplicate); `views/api/challenges.py` (admin preview + check answer); `views/media.py` (list, upload for the markdown editor, download, trash, delete); `templates/admin/{categories,challenges}/*`, `templates/base/editor-renderer.html`; `forms/{categories,challenges}.py` | Challenge files -> storage area `challenges`; media -> `media`. Category search with status filter (latest legacy commit). |
| **admin-events** | `views/admin/events.py` (event CRUD, event roles, event challenges incl. add multiple, delete event challenge, view/delete transactions); `views/admin/teams.py` + `views/teams.py` (team CRUD, recover, picture); `views/admin/organizations.py` (org CRUD, logo); `views/admin/dashboards.py`; `templates/admin/{events,teams,organizations,dashboards}/*`; `forms/{events,teams,organizations}.py` | Owns the only ledger DELETE (transaction correction). Team pictures -> `teams`, org logos -> `organizations`. |
| **admin-courses** | `views/admin/courses.py` (course CRUD, course types CRUD, section/question create/edit/delete, move up/down); `templates/admin/courses/*`; `forms/courses.py` | Reorder = swap `position` of two rows in one transaction. Cover/header images go through `media`. |
| **data-migration** (deferred until prod access) | all `models/*.py`, GridFS buckets (avatar, media, challenge files, team picture, org image); `scripts/backup-mongodb.py`, `scripts/migrate_db_noppakao.py` | Fill `legacy_id`; GridFS -> MinIO keys `<area>/<ownerId>/legacy-<gridfsId>-<name>`; `disactive` -> `deleted`/`suspended`; `Team.members` -> `team_members`; `User.enrolled_course` -> `enrollments`; OAuth2Token -> `accounts`; bcrypt hashes copy into `accounts.password` (provider `credential`) and verify as-is, Werkzeug hashes cannot; dedupe ledger rows that violate the new unique indexes (keep the earliest). Another agent has started notes in `docs/migration/`. |

Dropped legacy code (do not port): `views/upload_data.py` (imports a missing `forms.flags`, never
registered), `static/brython/monitors` (empty scaffold), `models/request_cache.py` (replaced by
SQL joins), `Media.ticket/breach` (point at models that do not exist), `scripts/init-admin.py`,
`scripts/init-config.py`, `scripts/mock-data.py` (replaced by `packages/db/prisma/seed.ts`).
