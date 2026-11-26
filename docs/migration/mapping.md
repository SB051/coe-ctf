# Mongo -> Postgres (Prisma) field mapping

Source: legacy repo `noppakao` (mongoengine 0.29, `pyproject.toml`), Mongo `mongo:7` (`docker-compose.yml`), DB name `noppakaodb` (`noppakao/default_settings.py:2`).
Target: Postgres via **Prisma** (`packages/db/prisma/schema.prisma`, being written in parallel). The model names below are proposals. Once the real schema is in place, line this file up with it; the schema wins on naming.

All citations are `noppakao/models/<file>:<line>` unless the path says otherwise.

## 0. Conventions and global facts (read first)

### How references are stored on disk
| Declared as | Stored as | Where |
|---|---|---|
| `ReferenceField(..., dbref=True)` | `DBRef` `{ "$ref": "<collection>", "$id": ObjectId }` | almost every model |
| `ReferenceField(...)` (no dbref) | **plain `ObjectId`** | **only `transactions.py:20-25`** (event, event_challenge, team, user). The `$match: {event: ObjectId(..)}` aggregations in `events.py:195,269,301` depend on this. |
| `ListField(ReferenceField(dbref=True))` | array of DBRef | `users.py:33` (enrolled_course), `teams.py:17` (members) |
| `FileField()` / `ImageField()` | `ObjectId` pointing to `fs.files._id` (default bucket `fs`) | users.avatar, teams.picture, challenge_resources.file, organizations.image/logo |
| `FileField(collection_name="media")` | `ObjectId` pointing to `media.files._id` (bucket **`media`**) | `media.py:8` |
| `DictField` | embedded document, string keys | users.resources, configs.level_exp_table |
| `BinaryField` | BSON Binary (subtype 0), or possibly a string on old docs | users.password |

The reader must handle **both** DBRef and plain ObjectId for every reference, the way `request_cache.reference_id` already does (`request_cache.py:20-27`). Assumption: very old docs may hold a different form than the current code writes.

### Silently ignored kwargs (constraints that never applied)
mongoengine `BaseField.__init__(**kwargs)` puts unknown kwargs into `__dict__` and validates nothing with them. As a result:
- `require=True` (typo for `required`) is ignored, so the field is effectively optional: `categories.py:15,16`, `teams.py:20,22`.
- `auto_now=True` is not a mongoengine option (it is a Django option). It is ignored: the value is set only at creation through `default=`, or wherever a view assigns it by hand. So every `updated_date`/`created_date` that has `auto_now` is **only "created at"** unless a view updates it. Affected: `categories.py:21`, `challenges.py:17,19,39,41`, `course.py:24,27,47,50,79,82,121`, `events.py:22,23,32,34,369,371`, `organizations.py:23`, `teams.py:24`, `users.py:38,260`.
- `IntField(min=0)` and `IntField(max=0)` are ignored. The real kwargs are `min_value`/`max_value`. So `event_challenges.first_blood_score`/`success_score` may be negative and `hint_score`/`fail_score` **may be positive** (`events.py:380-384`).
- I could not verify this against an installed venv (none exists locally). It is based on the mongoengine 0.29 source. **Assumption, low risk.**

### Choices
mongoengine enforces `choices` on `.save()`/`.validate()` only. Docs written by older code, by raw pymongo (`scripts/migrate_db_noppakao.py`), or by `update()`/`update_many()` bypass it. Every enum below gets a cleaning rule: **map known values, and send unknown values to the quarantine report. Never coerce them silently.**

### Status vocabulary
`STATUS_CHOICES = ["active", "disactive"]` (the typo is in the code). Values used in code but **outside** the choices:
- `users.status`: `"unregistered"` (`web/views/admin/accounts.py:72`, `web/views/accounts.py:54`). It has no choices (`users.py:28`).
- `media.status`: `"trash"` (`web/views/media.py:102`). It has no choices (`media.py:21`).

Proposed Prisma enum: `enum RecordStatus { ACTIVE INACTIVE }` with `@@map` values `active`/`inactive`. `disactive` maps to `INACTIVE`. Users and media get their own enums (see below).

### Datetimes: timezone risk
All defaults use naive `datetime.datetime.now` (local time). The web container mounts the host `/etc/localtime` (`docker-compose.yml`, web.volumes), and pymongo stores naive datetimes **as if they were UTC**. So the stored values are very likely **Bangkok wall-clock time labelled UTC** (+07:00 skew). This is an **assumption**, verified in `questions.md` Q7 by comparing `_id.getTimestamp()` with `created_date`. Exception: `oauth2_tokens.expires` uses `utcfromtimestamp` (`web/oauth2.py:26,271`).
Rule: once confirmed, convert with `created_date - interval '7 hours'` and store `timestamptz`. Prisma `DateTime @db.Timestamptz(3)`.

### DateField vs DateTimeField
`DateField` (`events.py:388,389,465,466`, for event_challenges and event_roles) has its `to_mongo` truncate to midnight. Docs therefore hold `YYYY-MM-DDT00:00:00Z`. Target `DateTime @db.Timestamptz` for consistency, flagged "date precision only". If a precise time is needed, fall back to `_id.getTimestamp()` for `createdAt`.

### `create_date` vs `created_date`
`course_content.create_date` (`course.py:81`) and `transaction_course.create_date` (`course.py:120`) differ from the `created_date` used everywhere else. Both map to Prisma `createdAt`.

### IDs
Every table gets `id String @id @db.Uuid` (deterministic UUIDv5 of the ObjectId, see `plan.md` §2) plus `legacyId String? @unique @db.Char(24)`.
Audit columns `createdById`/`updatedById` become `String? @db.Uuid` FKs to `User` with `onDelete: SetNull`. They are **nullable everywhere**, because dangling references are likely.

---

## 1. `organizations`: DUPLICATE CLASS

Two classes map to the same collection `organizations`:

| Field | `users.py:10-14` (`users.Organization`) | `organizations.py:9-24` (`organizations.Organization`) |
|---|---|---|
| name | `StringField(required)` `:12` | `StringField(min 4, max 255, required)` `:12` |
| logo | `ImageField()` (GridFS `fs`) `:13` | - |
| provice (typo of province) | `StringField()` `:14` | - |
| description | - | `StringField()` `:13` |
| image | - | `ImageField()` (GridFS `fs`) `:14` |
| status | - | `StringField(required, default "active")`, no choices `:16` |
| created_by | - | `Ref User dbref` `:18` |
| last_updated_by | - | `Ref User dbref` `:19`. **Named differently from `updated_by` elsewhere.** |
| created_date | - | `DateTimeField(required, default now)` `:21` |
| updated_date | - | `DateTimeField(required, default now, auto_now ignored)` `:22` |

Which class wins: `models/__init__.py:2` imports `users` first and `:8` imports `organizations` second, and `models.Organization` resolves to `organizations.Organization`. The string reference `ReferenceField("Organization")` in `users.py:30` is resolved through mongoengine's global document registry, where the **last registered class (organizations.py)** wins. Documents written through `users.Organization` (if any) may carry `logo`/`provice`. With `strict` on by default, loading those documents through the other class would raise `FieldDoesNotExist`. So either none exist, or nobody reads them. Q11 in `questions.md` checks this.

**Merge proposal (Prisma `Organization` model, `@@map("organizations")`):**
| Prisma field | Type | From | Rule |
|---|---|---|---|
| id / legacyId | Uuid / Char(24) | `_id` | |
| name | `String @db.VarChar(255)` | name | Trim. If shorter than 4 chars, keep it (old docs bypassed `min_length`) and report it. |
| description | `String?` | description | |
| province | `String?` | `provice` | Rename and fix the typo. |
| imageFileId | `String? @db.Uuid` -> `StoredFile` | `image` ?? `logo` | Prefer `image`. If both exist and differ, keep `image` and report `logo`. |
| status | `RecordStatus @default(ACTIVE)` | status | Missing becomes ACTIVE. Unknown values go to quarantine. |
| createdById | `String?` FK User | created_by | |
| updatedById | `String?` FK User | **last_updated_by** | Rename. |
| createdAt | Timestamptz | created_date ?? `_id` ts | |
| updatedAt | Timestamptz | updated_date ?? createdAt | |

Note: `teams.organization` is a **free-text** `StringField` (`teams.py:14`), not a reference. Keep it as text and do not FK it.

## 2. `users` (`users.py:17-39`) -> Better Auth `User` + `Account`
Better Auth core models with the Prisma adapter: `User`, `Session`, `Account`, `Verification`. The extra fields below go in `user.additionalFields` or come from plugins (`username`, `admin`).

| Mongo field | Type / constraint | Prisma target | Rule |
|---|---|---|---|
| `_id` | ObjectId | `User.id` (uuid v5) + `legacyId` | |
| avatar `:19` | FileField (`fs`) | `User.avatarFileId -> StoredFile`. `User.image` = public URL of that file | If no avatar, `image = picture_url` when not empty. |
| display_name `:20` | Str, default "", max 255 | `User.displayUsername`? / `User.name` | Better Auth `name` is required: `display_name` or `first_name + ' ' + last_name` or `username`. |
| first_name `:21` | Str required, max 128 | `User.firstName String` | Possibly `None` on OAuth users (`web/oauth2.py:47,152` may pass None). Rule: `''` if missing. |
| last_name `:22` | Str required, max 128 | `User.lastName String` | Same rule. LINE users get `""` (`oauth2.py:140-144`). |
| username `:24` | Str required **unique**, max 64 | `User.username String @unique` (username plugin) | Lowercase-collision check. OAuth sets username = email (`oauth2.py:44`), and that can exceed 64 chars. LINE may set username = display name with spaces (`oauth2.py:148`). Rule: keep as is. Report anything that fails the new username regex. |
| password `:25` | Binary required, default `b""` | `Account { providerId: "credential", accountId: user.id, password }` | Decode bytes as UTF-8. `""` or missing means **no credential account** (OAuth-only user). Formats: `$2b$`/`$2a$` (Flask-Bcrypt), `pbkdf2:`/`scrypt:` (werkzeug fallback, `users.py:206-220`). See plan §5. |
| email `:26` | Str required **unique**, max 128 | `User.email String @unique` | Lowercase and trim. Better Auth matches emails case-sensitively, so case-only duplicates must be found **before** cutover (Q14). An empty `""` email can exist once (LINE, `oauth2.py:151`). Rule: PO decision (placeholder `<legacyId>@users.invalid` + `emailVerified=false`). |
| (none) | | `User.emailVerified Boolean` | `true` if the user has any OAuth `resources` entry with that email. Otherwise `false`. **PO decision.** |
| phone_number `:27` | Str max 10, default "" | `User.phoneNumber String?` | `""` becomes null. |
| status `:28` | Str, default active, **no choices** | `User.status UserStatus` enum {ACTIVE, INACTIVE, UNREGISTERED} (+ `banned` from the admin plugin for INACTIVE?) | Values seen in code: active, disactive, unregistered. Unknown values go to quarantine. |
| roles `:29` | List[Str], default ["user"] | `User.role String` (admin plugin, comma-separated), or `roles Role[]` (Postgres enum array) | Dedupe. OAuth flows append without checking (`oauth2.py:77-84`), giving duplicates like `["user","user","staff"]`. Values in code: user, admin, staff. The admin form is a free `TagListField` (`web/forms/accounts.py:104`), and `roles=[roles]` (`web/views/admin/accounts.py:146`) can store a **nested list**. Flatten it. Unknown roles go to report. |
| organization `:30` | Ref Organization dbref | `User.organizationId String? @db.Uuid` FK SetNull | Dangling refs become null and get reported. |
| picture_url `:31` | Str default "" | `User.image` (only when there is no avatar) | Facebook URLs are `http://` (`oauth2.py:172`). Keep them. |
| resources `:32` | DictField `{provider: userinfo}` | `User.legacyOauthProfiles Json?` + derived `Account` rows (plan §6) | Providers: google, facebook, line, psu, engpsu (`web/oauth2.py:285-293`). Contains PII. Keep it only if the PO agrees. |
| enrolled_course `:33` | List[Ref Course dbref] (the `default=[]` sits on the inner field, which is a no-op) | **merged into `Enrollment`** | Views read only `EnrollCourse` (`web/views/courses.py:38`). Rule: create an `Enrollment` row for each listed course that has none, with `source='legacy_list'`. |
| created_date `:35` | DT required | `createdAt` | |
| updated_date `:36` | DT required | `updatedAt` | |
| last_login_date `:37` | DT required, `auto_now` ignored | `User.lastLoginAt DateTime?` | Set on OAuth login (`oauth2.py:261`). For password logins: unknown. |
| *undeclared* `subid` | written by `oauth2.py:149` | `Account.accountId` for LINE | Because `strict` is on, `User(subid=...)` probably raises. The LINE flow is likely broken and the field likely absent. Q11 checks this. |

## 3. `enroll_course` (`users.py:253-263`) -> `Enrollment`
| Field | Type | Prisma | Rule |
|---|---|---|---|
| user | Ref dbref required | `userId` FK Cascade | Dangling refs go to quarantine. |
| course | Ref dbref required | `courseId` FK Cascade | Same. |
| index | Int required default 1 | `currentIndex Int @default(1)` | |
| created_date / updated_date | DT | createdAt / updatedAt | |
| last_accessed | DT, `auto_now` ignored | `lastAccessedAt DateTime?` | |
| status | active/disactive | RecordStatus | |
| | | `@@unique([userId, courseId])` | **Not enforced in Mongo.** Dedupe: keep the earliest `_id` and max(index), and report the rest. |

## 4. `categories` (`categories.py:7-22`) -> `Category`
| Field | Type | Prisma | Rule |
|---|---|---|---|
| name | Str required unique, max 50 | `name String @unique @db.VarChar(50)` | Check case-insensitive duplicates. |
| status | required, choices | RecordStatus | |
| created_by / updated_by | Ref dbref, **`require=True` typo, so optional** `:15-16` | nullable FK | |
| created_date / updated_date | DT | | |

## 5. `challenges` (`challenges.py:23-42`) -> `Challenge`
| Field | Type | Prisma | Rule |
|---|---|---|---|
| name | Str required max 256 | `String @db.VarChar(256)` | |
| description | Str | `String?` (markdown/HTML) | May embed legacy URLs. Scan them (Q16). |
| category | Ref dbref **optional** | `categoryId String?` FK SetNull | |
| hard_level | choices easy/medium/hard, optional | `difficulty Difficulty?` | |
| hint | Str | `String?` | |
| answer | Str required max 512 | `answer String` | **Stored in plaintext.** For `flag` it is the inner part only. The full flag is `event.flag_prefix + "{" + answer + "}"` (`events.py:395`). Keep plaintext (needed for checking). PO may opt to hash. |
| answer_type | flag/plaintext, default flag | `AnswerType` enum | |
| challenge_url | Str | `challengeUrl String?` | |
| status, created_*, updated_* | | standard | `created_by` required but may dangle. |
| *undeclared legacy* `challenge_file`, `problem_solvers`, `uploaded_date` | referenced by `challenges.py:44-50` and `web/views/challenges.py:80-87` but not declared | if present: `challenge_file` becomes a `ChallengeResource` row. The others are dropped. | Q11. |

## 6. `challenge_resources` (`challenges.py:12-20`) -> `ChallengeResource`
challenge (Ref dbref, **optional**; dangling or null goes to quarantine), file (FileField `fs`, becomes `fileId -> StoredFile`; missing or broken GridFS goes to report), status, audit. `created_date` has `auto_now` (ignored).

## 7. `media` (`media.py:6-21`) -> `Media`
| Field | Type | Prisma | Rule |
|---|---|---|---|
| file | FileField required, **bucket `media`** | `fileId -> StoredFile` | |
| name | Str required | String | |
| type | choices image/file | `MediaType` enum | |
| ticket / breach | Ref dbref to **`Ticket`/`DataBreach`, models that do not exist in this codebase** (copied from another project) | **drop** (keep the raw ObjectId in `legacyExtra Json?` if not null) | Q11. |
| is_encrypted | Bool default false | `isEncrypted Boolean` | Decryption needs `models.utils.EncryptedManager` (`web/views/media.py:46`), and **that class does not exist** in `models/utils.py`. Copy the ciphertext as-is and flag it. The key derives from owner id + `created_date.isoformat(ms)`, so **do not alter created_date or owner for encrypted rows** (store the original in `legacyExtra`). |
| ip_address | Str default 0.0.0.0 | `ipAddress String?` (`@db.Inet`) | `0.0.0.0` becomes null. |
| owner | Ref dbref optional | `ownerId` FK SetNull | |
| status | required, **no choices** | `MediaStatus {ACTIVE TRASH INACTIVE}` | `trash` (`web/views/media.py:102`). |
| created_date / updated_date | DT | | |

## 8. `course_type` (`course.py:43-52`) -> `CourseType`
name (Str, **not required**, so nullable; dedupe by name?), status, dates. No audit refs.

## 9. `course` (`course.py:10-29`) -> `Course`
name (**not required** `:12`, so `String?`; report the empty ones), description, level (free `String?`, no choices), owner (Ref required, FK), type (Ref CourseType required, FK; dangling goes to quarantine), cover_image (Ref **Media**, `coverMediaId` FK SetNull), audit, status.

## 10. `course_content` (`course.py:55-84`) -> `CourseContent`
| Field | Prisma | Rule |
|---|---|---|
| course (required) | `courseId` FK Cascade | |
| type header/section/question | `CourseContentType` enum | |
| `exp_` (trailing underscore) `:61` | `exp Int @default(0)` | null becomes 0. Used in the EXP aggregate (`users.py:60`). |
| index (Int, **optional**) | `position Int?` | Rule: when null, order by `_id` within the course. Duplicates are allowed. Report them. |
| header (required), header_description | String / String? | |
| header_image -> Media | `headerImageMediaId` | |
| content | `String?` (HTML/markdown) | URL rewrite (Q16). |
| course_question -> Challenge | `challengeId String?` | Expect it to be non-null when type = question. Report any that are null. |
| **`create_date`** `:81` | `createdAt` | Name inconsistency. |
| audit, status | | |

## 11. `transaction_course` (`course.py:112-125`) -> `CourseProgress` (or `CourseTransaction`)
type (section/question), course, course_content, course_question (opt), created_by (= the learner), **`create_date`**, result (success/failed, **not required**, so null becomes `success` per the default), status. Index `(userId, courseContentId)`. Duplicates are expected and must be **kept**: streaks count days (`users.py:121-172`), and EXP sums every success row (see the aggregation at `users.py:42-63`, which double-counts duplicates; reproduce that in verification, decide separately).

## 12. `events` (`events.py:12-35`) -> `Event`
| Field | Prisma | Rule |
|---|---|---|
| code (unique max 256) | `code String @unique` | |
| name, description | | |
| type solo/team | `EventType` enum | |
| flag_prefix (required) | `flagPrefix String` | |
| started_date / ended_date | `startsAt` / `endsAt` | Check `ended >= started`, report violations. |
| register_started/ended_date | `registerStartsAt/EndsAt` | Defaults to now, so it may be meaningless. |
| publish_started/ended_date | `publishStartsAt/EndsAt` | **Legacy field `publish_date`**: `scripts/migrate_db_noppakao.py` renames it with raw pymongo. If it was not run, use `coalesce(publish_started_date, publish_date)`. |
| status (**not required** `:31`) | RecordStatus | Missing becomes ACTIVE. |
| audit | | |

## 13. `event_challenges` (`events.py:375-390`) -> `EventChallenge`
event, challenge (required FKs). first_blood_score / success_score / hint_score / fail_score are `Int`. **The sign constraints were never enforced** (§0). Prisma cannot express CHECK, so add it in raw migration SQL:
`CHECK (first_blood_score >= 0 AND success_score >= 0 AND hint_score <= 0 AND fail_score <= 0)`. Add it **only after** Q18 shows no violations. Otherwise add it as `NOT VALID` and let the PO decide. Do not rewrite historic scores. `created_date`/`updated_date` are **DateField** (midnight only). Dedupe `(event, challenge)` among active rows: report only. Transactions point at specific rows, so do not merge them.

## 14. `event_roles` (`events.py:457-467`) -> `EventParticipant`
role competitor/contributor (`EventRole` enum), event, user, status, audit, DateField dates. `@@unique([eventId, userId])` is not enforced in Mongo. Rule: keep the latest active row and report the rest.

## 15. `event_competitors` (`events.py:361-372`) -> `EventCompetitor` (team registration)
event (required), team (opt), team_name (default ""; a snapshot of the name), created_by (= the registering user), status. Read with `distinct("team")` (`web/views/events.py:145`), so duplicates exist by design. Keep all of them, or dedupe `(event, team)` and keep the latest: **PO decision.**

## 16. `teams` (`teams.py:9-25`) -> `Team` + `TeamMember`
| Field | Prisma | Rule |
|---|---|---|
| event (Ref, **optional**) | `eventId String?` FK | |
| name (required max 255) | String | |
| organization (**free text**) | `organizationName String?` | Not an FK. |
| picture (FileField `fs`) | `pictureFileId -> StoredFile` | |
| members (List[Ref dbref]) | **join table `TeamMember { teamId, userId, @@id([teamId,userId]) }`** | Dedupe members inside the array and drop dangling refs. A user can be in **several active teams of the same event** (nothing prevents it, see `web/views/events.py:114,198`). Report this. A unique `(eventId, userId)` needs `eventId` denormalised onto TeamMember, plus raw SQL. PO decision. |
| status, created_by/updated_by (**`require` typo**, so optional) | | |

## 17. `transactions` (`transactions.py:13-26`) -> `Submission` (keep the name `Transaction`?)
**References are plain ObjectId, not DBRef.**
| Field | Prisma | Rule |
|---|---|---|
| type hint/answer | `SubmissionType` enum | |
| status first_blood/success/fail/hint | `SubmissionStatus` enum | |
| score (Int required) | `score Int` | **Copy verbatim, never recompute.** It is the score that was awarded at that time. |
| event (required) | `eventId` FK Restrict | |
| event_challenge (required) | `eventChallengeId` FK Restrict | Dangling refs: keep the row in quarantine. Scores must still reconcile (§verification). |
| answer (required, `""` for hints `web/views/api/event_challenge.py:47`) | `answer String` | Contains submitted flags, including wrong ones. |
| team (optional) | `teamId String?` | For team events it can be null when the user had no team (`web/views/events.py:257`). |
| user (required) | `userId` FK Restrict | |
| created_date | `createdAt` | |

**First blood:** the check is not atomic and not scoped to an event (`web/views/events.py:244,256`), so **several `first_blood` rows per event_challenge are possible**. The target wants a partial unique index, which Prisma cannot express, so raw SQL:
`CREATE UNIQUE INDEX submission_first_blood_uq ON submission(event_challenge_id) WHERE status = 'first_blood';`
Rule for duplicates: **PO decision.** Default proposal: keep the earliest by `(created_date, _id)` as first_blood, change the others' **status** to `success`, **keep their score unchanged** (so totals still match), and record the original status in `legacyStatus`.

**Hints:** at most one per (owner, event_challenge) was intended. This is not enforced. Keep duplicates.

## 18. `configs` (`config.py:4-15`) -> `LevelThreshold { level Int @id, minExp Int }`
`config_id` is unique with default `level_config`. `level_exp_table` is a DictField; in Mongo the keys are **strings** `"1".."5"` (`scripts/init-config.py:12-18`; the int keys in the model default would not be BSON-encodable). Rule: `parseInt(key)` and `parseInt(value)`, and report non-numeric entries. `__str__` references fields that do not exist (`config.py:16`). Ignore it.

## 19. `oauth2_tokens` (`oauth2.py:8-29`) -> **not migrated** (plan §6)
user (Ref dbref, optional), name (provider), token_type, access_token (required), refresh_token, expires. The **expires value is garbage**: `utcfromtimestamp(expires_in)` gives about 1970-01-01 (`web/oauth2.py:271`). `update_token` is broken (`web/oauth2.py:20`, `.first()` on an instance). A new row is inserted on every login and none are ever deleted.

## 20. GridFS -> `StoredFile`
`StoredFile { id, bucket String /* 'fs'|'media' */, objectKey String @unique, filename String, contentType String?, size BigInt, sha256 String, legacyGridfsId Char(24) @unique, uploadedAt }`. GridFS `md5` may be missing (drivers on Mongo 7 do not write it), so compute sha256 during the copy.

## 21. Collections NOT in the models, but possibly present
`fs.files/fs.chunks`, `media.files/media.chunks`. Possibly leftovers from earlier code: `upload_data`/submit-flag (`web/views/upload_data.py:76,102`), `organization_user_roles` (`web/oauth2.py:116`), `tickets`, `data_breaches`. Q2 lists every collection. Anything not in this file goes to the PO with the doc count.

## 22. Dirty-data cleaning rules (summary)
| # | Problem | Rule |
|---|---|---|
| D1 | Dangling ref, optional field | null + report |
| D2 | Dangling ref, required field (event, user, course...) | quarantine table `_migration_quarantine(collection, legacy_id, reason, doc jsonb)` |
| D3 | Unknown enum value | quarantine (users/media: map known extras) |
| D4 | Missing required string | `''` (names) or quarantine (keys like `email`, `code`) |
| D5 | Duplicate where target unique | deterministic winner (earliest `_id`), losers reported, FKs rewired |
| D6 | DBRef vs ObjectId vs embedded doc | normalise via `refId()` |
| D7 | Naive local datetime | -7h then timestamptz (after Q7 confirms) |
| D8 | Score sign violations | keep values; CHECK `NOT VALID` |
| D9 | Duplicate first blood | see §17 |
| D10 | Nested/duplicate roles | flatten + dedupe |
| D11 | GridFS ref to a missing file / missing chunks | null file FK + report |
| D12 | Legacy undeclared fields | report counts; migrate only what the table says |
