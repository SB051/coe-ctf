# Spec: Accounts & Admin Content (legacy `noppakao` -> `coe-ctf`)

Source of truth: legacy Flask/MongoDB app at `noppakao/` (repo `Desktop/Projects/noppakao`). All `file:line` citations are relative to that repo root.
Status words used below:
- **port as-is**: the rewrite must reproduce this behavior.
- **fix in rewrite**: legacy behavior is a bug or hole; the rewrite must NOT reproduce it (intended behavior given).
- **(verify)**: depends on library internals not visible in the repo; confirm before relying on it.

Rule IDs (`ACC-R*`, `ADM-R*`, ...) and test IDs (`*-T*`) are referenced by the port tickets.

---

## 0. Cross-cutting facts (read first)

| # | Fact | Source |
|---|------|--------|
| X-1 | Blueprints are auto-discovered: every module under `web/views/` exposing `module` is registered; an import error in a module is **logged and the blueprint silently skipped**. `web/views/upload_data.py` imports `forms.flags` which does not exist (`web/forms/__init__.py:1`), so `/upload_data/*` is **never registered** (dead). | `noppakao/web/views/__init__.py:21-62` |
| X-2 | Admin blueprints are nested under `/admin` (`admin.<name>` endpoints); API blueprints under `/api`. | `noppakao/web/views/admin/__init__.py:5`, `noppakao/web/views/api/__init__.py:3` |
| X-3 | Roles are free strings in `User.roles` (default `["user"]`). Only `admin` is checked by the web app. `staff` is only appended by the unused PSU/ENGPSU OAuth paths. | `noppakao/models/users.py:29`, `noppakao/web/oauth2.py:76-84,106-109` |
| X-4 | `roles_required(*roles)`: unauthenticated -> **403** (not a login redirect); authenticated without any listed role -> 403, body `"You don't have permission."` | `noppakao/web/acl.py:18-37` |
| X-5 | `login_required` (Flask-Login): unauthenticated -> redirect to `/login` (GET adds `?next=`). | `noppakao/web/acl.py:46-53` |
| X-6 | Session user loader only accepts `status="active"` users; a user deactivated mid-session is logged out on the next request. | `noppakao/web/acl.py:40-43` |
| X-7 | **No global CSRFProtect.** CSRF is only enforced by Flask-WTF `FlaskForm.validate_on_submit()`. Every GET-triggered mutation and every plain-request view (media upload, course reorder) has **no CSRF protection**. The Flask-WTF token is per-session, so any form page yields a token valid for every other form. | grep: no `CSRFProtect` in repo |
| X-8 | The recent commit 6b5b6dc disabled CSRF only on GET search forms (`SearchCategoryForm`, `SearchOrganizationForm`; `ChallengeSearchForm` already). **Impact: none** (read-only GET filters). Port as-is (search = GET query string, no token). | `noppakao/web/forms/categories.py:21-26`, `noppakao/web/forms/organizations.py:45-49`, `noppakao/web/forms/challenges.py:63-71` |
| X-9 | `SECRET_KEY` default is the committed string `noppakao-secretkey` (also in `.env.example`). If prod uses it, sessions (which carry the Flask-Login user id) can be forged -> login as any user. **fix in rewrite**: required secret from env, app refuses to boot without it. | `noppakao/default_settings.py:5`, `.env.example:2` |
| X-10 | No `MAX_CONTENT_LENGTH` anywhere -> **no server-side upload size limit** on any upload. **fix in rewrite** (see per-feature limits). | grep: absent |
| X-11 | Uploaded files are served with the **client-supplied** `content_type` and from the app origin. A file named `x.png` uploaded with `Content-Type: text/html` is served as HTML -> stored XSS. Applies to avatars, org logos, media, challenge files. **fix in rewrite**: sniff/whitelist MIME server-side, serve with `X-Content-Type-Options: nosniff` and `Content-Disposition: attachment` for non-images. | `noppakao/web/views/accounts.py:257-261`, `noppakao/web/views/media.py:40-44,75` |
| X-12 | mongoengine `DateTimeField(..., auto_now=True)` — mongoengine has no `auto_now`; the kwarg is ignored **(verify)**. So `updated_date` fields are only updated where code sets them explicitly. Rewrite: set `updated_at` on every update (DB default + trigger or ORM hook). | `noppakao/models/categories.py:20-22`, `noppakao/models/organizations.py:22-24`, `noppakao/models/challenges.py:39-41` |
| X-13 | Status vocabulary is `"active"` / `"disactive"` (sic) for categories, challenges, challenge resources, users, organizations; users also have `"unregistered"`; media uses `"trash"`. Rewrite: enum `active | inactive` (+ `unregistered` for users); migrate `disactive` -> `inactive`. | `noppakao/models/categories.py:4`, `noppakao/models/challenges.py:5`, `noppakao/web/views/accounts.py:54-58` |
| X-14 | Errors: most `objects.get(id=...)` calls with a bad/unknown id raise -> **HTTP 500**. Rewrite: 404 for unknown ids, 400 for malformed ids. | e.g. `noppakao/web/views/admin/categories.py:55,83` |

---

## 1. Consolidated ROLE x ACTION permission matrix (whole app)

Legend: **A** = anonymous, **U** = logged-in non-admin (`user`/`staff`), **Ad** = admin. `Y` allowed, `-` denied (redirect to login for `login_required`, 403 for `roles_required`), `Y!` = allowed in legacy but it is a hole (**fix in rewrite** column gives intended), `500` = route crashes / dead.

### 1a. Accounts / profile / org / media (this spec)

| Route (method) | View | A | U | Ad | Rewrite intent | Source |
|---|---|---|---|---|---|---|
| `/` GET | index.index | - | Y (redirect) | Y (redirect) | same | `noppakao/web/views/index.py:16-26` |
| `/login` GET/POST | accounts.login | Y | redirect `/events/` | Y (form shown again) | same; admin also redirected | `noppakao/web/views/accounts.py:38-67` |
| `/register` GET/POST | accounts.register | Y | Y | Y | anonymous only | `noppakao/web/views/accounts.py:70-112` |
| `/logout` GET | accounts.logout | - | Y | Y | POST + CSRF | `noppakao/web/views/accounts.py:115-120` |
| `/user/<user_id>/setup_password` GET/POST | accounts.setup_password | **Y!** | **Y!** | **Y!** | only the `unregistered` user via one-time token | `noppakao/web/views/accounts.py:123-139` |
| `/login/<name>`, `/auth/<name>` GET | OAuth | Y | Y | Y | same (google only) | `noppakao/web/views/accounts.py:142-187` |
| `/profile` GET | accounts.index | - | Y | Y | same | `noppakao/web/views/accounts.py:26-35` |
| `/edit_user` GET/POST | accounts.edit_user | 500 (no `login_required`) | Y | Y | login required | `noppakao/web/views/accounts.py:190-223` |
| `/setup_user` GET/POST | accounts.setup_user | 500 on POST (no `login_required`) | Y | Y | login required | `noppakao/web/views/accounts.py:226-247` |
| `/change_password` GET/POST | accounts.change_password | - | Y | Y | same | `noppakao/web/views/accounts.py:267-281` |
| `/avatar/<user_id>/<filename>` GET | accounts.get_user_avatar | Y | Y | Y | public read OK (see AV rules) | `noppakao/web/views/accounts.py:250-264` |
| `/organizations/information` GET/POST | organizations.information | - | Y | Y | GET only | `noppakao/web/views/organizations.py:23-27` |
| `/organizations/change` GET/POST | organizations.change | - | Y | Y | same | `noppakao/web/views/organizations.py:30-47` |
| `/organizations/<id>/logo_image/<filename>` GET/POST | organizations.display_image | Y | Y | Y | public GET only | `noppakao/web/views/organizations.py:50-58` |
| `/media` GET | media.index | - | 500 (template missing) | 500 | drop or admin list | `noppakao/web/views/media.py:24-28` |
| `/media/upload` GET/POST | media.upload | - | **Y!** (no CSRF, no type/size check) | Y | admin (course editor) only, POST+CSRF, images only | `noppakao/web/views/media.py:61-85` |
| `/media/<id>/download/<filename>` GET | media.download | **Y!** (ACL commented out) | Y | Y | public for images embedded in course content; see MED rules | `noppakao/web/views/media.py:31-58` |
| `/media/<id>/trash` GET | media.trash | - | owner | any | POST+CSRF | `noppakao/web/views/media.py:88-105` |
| `/media/<id>/delete` GET | media.delete (hard) | - | owner | any | POST+CSRF | `noppakao/web/views/media.py:108-124` |

### 1b. Admin content (this spec)

| Route (method) | View | A | U | Ad | Rewrite intent | Source |
|---|---|---|---|---|---|---|
| `/admin/accounts/` GET | list+search | - | - | Y | same | `noppakao/web/views/admin/accounts.py:26-54` |
| `/admin/accounts/create`, `/<id>/edit` GET/POST | create_or_edit | - | - | Y | same | `noppakao/web/views/admin/accounts.py:78-164` |
| `/admin/accounts/<id>/edit_user` GET/POST | edit_user (unlinked) | - | - | Y | drop | `noppakao/web/views/admin/accounts.py:167-212` |
| `/admin/accounts/<id>/delete` GET/POST | soft delete | - | - | Y (GET, no CSRF) | POST+CSRF | `noppakao/web/views/admin/accounts.py:57-65` |
| `/admin/accounts/<id>/recover` GET/POST | recover | - | - | Y (GET, no CSRF) | POST+CSRF | `noppakao/web/views/admin/accounts.py:68-75` |
| `/admin/categories/` GET | list+search | - | - | Y | same | `noppakao/web/views/admin/categories.py:24-40` |
| `/admin/categories/create`, `/<id>/edit` | create_or_edit | - | - | Y | same | `noppakao/web/views/admin/categories.py:43-77` |
| `/admin/categories/<id>/delete` GET/POST | soft delete | - | - | Y (GET, no CSRF) | POST+CSRF | `noppakao/web/views/admin/categories.py:80-88` |
| `/categories/` GET | (user bp) index | - | 500 (no template) | 500 | drop | `noppakao/web/views/categories.py:25-29` |
| `/categories/create` POST | (user bp) create | - | **Y!** (POST works, GET 500) | Y | drop (admin route covers it) | `noppakao/web/views/categories.py:32-69` |
| `/categories/<id>/edit`, `/<id>/delete` | (user bp) | - | 500 (`update_info` missing) | 500 | drop | `noppakao/web/views/categories.py:46,77` |
| `/admin/challenges/` GET/POST | list+search | - | - | Y | GET | `noppakao/web/views/admin/challenges.py:24-65` |
| `/admin/challenges/create`, `/<id>/edit` | create_or_edit | - | - | Y | same | `noppakao/web/views/admin/challenges.py:68-114` |
| `/admin/challenges/<id>/view_file_challenge` GET/POST | file manager | - | - | Y | same | `noppakao/web/views/admin/challenges.py:117-150` |
| `/admin/challenges/<id>/challenge_resource/<rid>/delete` POST | soft delete file | - | - | Y (CSRF) | same | `noppakao/web/views/admin/challenges.py:153-177` |
| `/admin/challenges/<id>/download_file` | dead (`upload_file` missing) | - | - | 500 | drop | `noppakao/web/views/admin/challenges.py:180-194` |
| `/challenges/` GET | (user bp) | - | 500 (template needs `event`) | 500 | drop | `noppakao/web/views/challenges.py:31-50` |
| `/challenges/create`, `/<id>/edit` POST | (user bp) create/edit challenge | - | **Y!** (crafted POST without file part saves; incl. `answer`) | Y | **drop route** | `noppakao/web/views/challenges.py:53-95` |
| `/challenges/<rid>/download_file` GET | challenge file download | - | Y if participant of an active, started event containing the challenge | Y | same + check resource status | `noppakao/web/views/challenges.py:98-144` |
| `/api/challenge/<id>` GET | full challenge JSON incl. **answer** | - | - | Y | same (admin only) | `noppakao/web/views/api/challenges.py:15-32` |
| `/api/challenge/<id>/check?answer=` GET | admin preview check | - | - | Y | POST body (keep answers out of logs) | `noppakao/web/views/api/challenges.py:35-52` |
| `/admin/organizations/` GET | list+search (active only) | - | - | Y | same | `noppakao/web/views/admin/organizations.py:23-32` |
| `/admin/organizations/create`, `/<id>/edit` | create_or_edit | - | - | Y | same | `noppakao/web/views/admin/organizations.py:35-81` |
| `/admin/organizations/<id>/logo_image/<filename>` | logo | - | - | Y | merge with public logo route | `noppakao/web/views/admin/organizations.py:84-93` |
| `/admin/dashboard/` GET/POST | static page | - | - | Y | same | `noppakao/web/views/admin/dashboards.py:22-26` |

### 1c. Other slices (listed for completeness; behavior belongs to their specs)

| Route | A | U | Ad | Note | Source |
|---|---|---|---|---|---|
| `/admin/events/*` (index, create, edit, event_roles, challenge, add_multiple_challenges, delete event challenge, view/delete transactions) | - | - | Y | all `roles_required("admin")` | `noppakao/web/views/admin/events.py:27-378` |
| `/admin/events/<event_id>/create`, `/admin/events/<event_id>/challenges/<ecid>/edit` | GET shows form (500 on save) | **Y!** can attach/modify event challenges | Y | **missing decorator** -> fix: admin only | `noppakao/web/views/admin/events.py:139-182` |
| `/admin/courses/*` (index, detail, create/edit, course_type CRUD, view, section create/edit) | - | - | Y | decorated | `noppakao/web/views/admin/courses.py:27-238` |
| `/admin/courses/<cid>/question/create`, `/question/edit/<qid>` | GET form | **Y!** | Y | **missing decorator** | `noppakao/web/views/admin/courses.py:240-278` |
| `/admin/courses/<cid>/section/<id>/delete` POST | 500 on save | **Y!** (no CSRF) | Y | **missing decorator** | `noppakao/web/views/admin/courses.py:281-303` |
| `/admin/courses/<cid>/section/<id>/up`, `/down` POST | **Y!** | **Y!** | Y | **missing decorator, no CSRF**: anyone can reorder content | `noppakao/web/views/admin/courses.py:306-345` |
| `/admin/teams/` index/create/edit/delete/picture | - | - | Y | | `noppakao/web/views/admin/teams.py:22-135` |
| `/admin/teams/<id>/recover` | - | **Y!** | Y | `login_required` only | `noppakao/web/views/admin/teams.py:114-120` |
| `/teams/<id>/delete`, `/teams/<id>/recover` | - | **Y!** any team (IDOR) | Y | no owner check | `noppakao/web/views/teams.py:168-185` |
| `/teams/`, `/teams/create`, `/teams/<id>/edit` | - | Y | Y | inner checks: see teams spec | `noppakao/web/views/teams.py:25-165` |
| `/teams/<id>/picture/<filename>` | Y | Y | Y | public | `noppakao/web/views/teams.py:188-199` |
| `/events/`, `/events/<id>/joiner|join|team/*|challenge|challenges/<id>/submit_challenge` | - | Y (inner checks) | Y | flag submitted via GET query string | `noppakao/web/views/events.py:38-302` |
| `/events/dashboards` | Y | Y | Y | | `noppakao/web/views/events.py:19-35` |
| `/dashboard/<event_id>` | - | Y | Y | | `noppakao/web/views/dashboards.py:29-32` |
| `/dashboard/<event_id>/publish_dashboard` | Y | Y | Y | public scoreboard (intended?) | `noppakao/web/views/dashboards.py:276-278` |
| `/course/*` (index, detail, content, dashboard, leaderboard, enroll, submit, complete, image) | - | Y | Y | | `noppakao/web/views/courses.py:26-398` |
| `/api/courses/<qid>` (hint) | - | Y | Y | | `noppakao/web/views/api/courses.py:12-14` |
| `/api/events/<eid>/event_challenges/<ecid>[/check]` (hint) | - | Y (inner checks) | Y | | `noppakao/web/views/api/event_challenge.py:13-64` |
| `/upload_data/*` | n/a | n/a | n/a | never registered (X-1) | `noppakao/web/views/upload_data.py` |

---

## 2. Accounts

### 2.1 Data model: `User` (`noppakao/models/users.py:17-39`)

| Field | Type / limit | Default | Notes |
|---|---|---|---|
| `username` | string, required, **unique**, max 64 | | login key; Google users get their email |
| `email` | string, required, **unique**, max 128 | | case-sensitive uniqueness in legacy |
| `password` | bytes (bcrypt hash) required | `b""` | `b""` = no password (Google users) |
| `first_name`, `last_name` | required, max 128 | | |
| `display_name` | max 255 | `""` | "Hacker name"; empty forces `/setup_user` |
| `phone_number` | max 10 | `""` | |
| `status` | string | `"active"` | values seen: `active`, `disactive`, `unregistered` |
| `roles` | list[string] | `["user"]` | |
| `organization` | ref Organization | null | single org (membership) |
| `avatar` | GridFS file | | |
| `picture_url` | string | `""` | Google picture, stored but **not used** by `get_avatar_url` |
| `resources` | dict | `{}` | raw OAuth userinfo keyed by provider (`resources["google"]`) |
| `enrolled_course` | list[ref Course] | | courses slice |
| `created_date`, `updated_date`, `last_login_date` | datetime | now | |

Rewrite note: a second `Organization` class is also declared in `noppakao/models/users.py:10-14` on the same collection (fields `logo`, `provice`); the one in `models/organizations.py` wins registration. **fix in rewrite**: single `organizations` table.

### 2.2 Password hashing

- ACC-R1: New hashes: bcrypt via Flask-Bcrypt (`generate_password_hash`, default 12 rounds). `noppakao/models/users.py:200-204`, `noppakao/web/views/accounts.py:98`. **port as-is** (bcrypt, cost >= 12).
- ACC-R2: Verification: try bcrypt; on `ValueError` (non-bcrypt/legacy hash) fall back to Werkzeug `check_password_hash` (pbkdf2/scrypt strings). `noppakao/models/users.py:206-220`. **port as-is** for migration: on successful legacy verify, re-hash with bcrypt (new behavior, recommended).
- ACC-R3: `change_password` verifies with plain `bcrypt.check_password_hash` (no fallback) -> 500 for Werkzeug-hashed or empty (`b""`, Google) passwords. `noppakao/web/views/accounts.py:274`. **fix in rewrite**: use the same verifier as login; Google-only users get "set a password" flow or are told they have no password.

### 2.3 Register — `GET/POST /register`
Entry: `noppakao/web/views/accounts.py:70-112`; form `RegistrationForm` `noppakao/web/forms/accounts.py:10-39`; template `noppakao/web/templates/accounts/register.html`.
Who: anyone (also logged-in users; no redirect).
Fields rendered: display_name, username, password, confirm_password, first_name, last_name, email (`register.html:27-67`).

- ACC-R4: Validation: username required, max 64; first/last name required, max 128; display_name max 255 (model-derived, `forms/accounts.py:10-26`); email required + email format (`forms/accounts.py:37-39`); password required; confirm_password required and must equal password (`forms/accounts.py:30-36`). **No minimum password length.** CSRF required.
- ACC-R5: Username taken -> re-render with `"This user is already in use"`; email taken -> `"This email is already in use"` (exact, case-sensitive match). Username check runs first. `accounts.py:84-92`.
- ACC-R6: Creates user with status `active`, roles default `["user"]`, `last_login_date=now`, bcrypt hash. **Not logged in**; redirect to `/login`. `accounts.py:94-112`.
- ACC-R7: display_name is **not** checked for uniqueness at register (it is at `/setup_user`). Port as-is or unify (open question).
- Fix in rewrite: case-insensitive uniqueness for username/email (normalize lowercase email), min password length (>= 8), redirect already-logged-in users away, rate limit.

### 2.4 Login — `GET/POST /login`
Entry: `noppakao/web/views/accounts.py:38-67`; `LoginForm` `noppakao/web/forms/accounts.py:70-76`; template `accounts/login.html`.

- ACC-R8: Already authenticated non-admin -> redirect `/events/`. Admin sees the login page again. `accounts.py:40-41`.
- ACC-R9: Lookup by **username only** (exact, case-sensitive); email login not supported. `accounts.py:48`.
- ACC-R10: Unknown user or wrong password -> `"Username หรือ Passwords ไม่ถูกต้องกรุณากรอกใหม่"` (same message for both; no enumeration). `accounts.py:50-52`.
- ACC-R11: Password is checked **before** status. Then: `unregistered` -> redirect `/user/<id>/setup_password`; `disactive` -> `"บัญชีถูกระงับ กรุณาติดต่อผู้ดูแลระบบ"`. `accounts.py:54-58`.
- ACC-R12: Success: `login_user` (no remember-me), `last_login_date = now`, save. Admin -> `/admin/events/`, else `/events/`. `?next=` is ignored. `accounts.py:60-67`.
- ACC-R13: Google-only users (`password=b""`) can never pass password login (bcrypt raises -> Werkzeug fallback returns False). `models/users.py:212-220`.
- Fix in rewrite: rate limiting / lockout; honor safe relative `next`.

### 2.5 Logout — `GET /logout`
`noppakao/web/views/accounts.py:115-120`: requires login; `logout_user()`, `session.clear()`, redirect `/login`. ACC-R14. Fix: POST + CSRF.

### 2.6 First-login setup — `GET/POST /setup_user`
Entry: `noppakao/web/views/accounts.py:226-247`; `SetupUser` `noppakao/web/forms/accounts.py:107-111`; template `accounts/setup_user.html`.
Trigger: `/` redirects any logged-in user with empty `display_name` here (`noppakao/web/views/index.py:20-21`).

- ACC-R15: Fields: display_name (InputRequired), organization (select; first option `("", "ไม่เลือก")` + active orgs). `accounts.py:231-233`.
- ACC-R16: If any user already has exactly that display_name -> `"Can't use display name"` (case-sensitive; also matches the current user). `accounts.py:234-236`.
- ACC-R17: Org chosen -> set `user.organization`; empty -> unchanged. Saves display_name; redirect `/`. `accounts.py:240-247`.
- Bug (fix): no `login_required` -> anonymous POST crashes 500.

### 2.7 Profile view — `GET /profile`
`noppakao/web/views/accounts.py:26-35`, template `accounts/index.html`. Login required.
- ACC-R18: Shows avatar (`get_avatar_url`), full name, email, phone (`"No Phone Number"` if empty), organization name (`"No Organization"`), Edit and Change Password buttons. `accounts/index.html:13-55`.
- The "ประวัติ" history table is **hardcoded sample rows** (`accounts/index.html:60-87`) — do not port the data; open question whether to build real history.
- View also loads `teams` and non-admin `users` ordered by `-score`, unused by the template. Drop.

### 2.8 Profile update — `GET/POST /edit_user`
Entry: `noppakao/web/views/accounts.py:190-223`; `EditUserForm` `noppakao/web/forms/accounts.py:114-132`; template `accounts/edit_user.html`.
(Note: `UpdateUserForm` `forms/accounts.py:42-67` is used only by the unlinked admin route `/admin/accounts/<id>/edit_user`; the self-service form is `EditUserForm`.)

- ACC-R19: Fields: uploaded_avatar, organization (active orgs only, **no "none" option**, so it is effectively required), display_name, first_name, last_name, phone_number. Email/username are **not editable** by the user.
- ACC-R20: phone_number optional; if given must be exactly 10 digits: messages `"หมายเลขโทรศัพท์ต้องมี 10 หลัก"`, `"กรุณากรอกเฉพาะตัวเลข 10 หลักเท่านั้น"`. `forms/accounts.py:125-132`.
- ACC-R21: Avatar: extension in `png, jpg, jpeg` (`"You can use only jpg , png"`); label recommends 250x230 px. No size limit, no content check. `forms/accounts.py:115-120`.
- ACC-R22: On GET, organization preselected with user's current org. `accounts.py:198-202`.
- ACC-R23: On save: avatar put/replaced in GridFS (filename + content_type from client); organization = selected; display_name, first_name, last_name, phone_number overwritten (blank allowed: first/last have **no validators** here, can be emptied). Redirect `/profile`. `accounts.py:204-223`.
- Fix in rewrite: login required (missing today -> anon 500); display_name uniqueness same as ACC-R16 (missing here); first/last required + max 128; image size limit (suggest 2 MB) and server-side image sniffing; strip EXIF optional.

### 2.9 Avatar retrieval — `GET /avatar/<user_id>/<filename>`
Entry: `noppakao/web/views/accounts.py:250-264`; URL built by `User.get_avatar_url` `noppakao/models/users.py:242-250` (changed in 475a156 to include `user_id`; old `/avatar/<filename>` self-only route removed in 6b5b6dc).

- AV-R1: No auth. Looks up user by id; if user has avatar, streams it with stored filename/content_type; otherwise (or any exception, incl. malformed id) -> empty **404**. `filename` path segment is ignored (cache-buster only). **port as-is** (public avatars are needed for scoreboards).
- AV-R2: No avatar -> UI falls back to `/static/images/hacker.png`; Google `picture_url` is not used. `models/users.py:249-250`.
- Risks: user ids become public via avatar URLs, which turns the `setup_password` hole (SEC-1) into a full account takeover; avatar served with client-supplied MIME (X-11). Inactive users' avatars still served (fine).

### 2.10 Change password — `GET/POST /change_password`
Entry: `noppakao/web/views/accounts.py:267-281`; `ChangePasswordForm` `noppakao/web/forms/accounts.py:142-158`.
- ACC-R24: All three fields required; confirm must equal new: `"The new password and confirmation password do not match."`. Wrong current -> field error `"The current password is incorrect"`. No min length.
- ACC-R25: On success saves bcrypt hash and redirects `/login` **without logging out** (user stays logged in, `/login` bounces them to `/events/`). Other sessions not invalidated. Fix: keep user logged in with a success toast (the commented flash `"รหัสผ่านใหม่ของคุณถูกตั้งค่าเรียบร้อยแล้ว"`, `accounts.py:279-280`), rotate session, invalidate other sessions.
- Fields are `StringField` (template forces `type=password`). Fix: password inputs.

### 2.11 Setup password (recovered users) — `GET/POST /user/<user_id>/setup_password`
Entry: `noppakao/web/views/accounts.py:123-139`; `SetupPassword` `noppakao/web/forms/accounts.py:79-90`.
- ACC-R26: Intended flow: admin "recovers" a user (ADM-R6) -> status `unregistered`, password `admin` -> user logs in with `admin` -> redirected here -> sets new password (confirm: InputRequired, min 6, equal: `"รหัสผ่านไม่ตรงกัน"`) -> status `active` -> redirect `/login`.
- **SEC-1 (critical, fix)**: no authentication and **no status check**: anyone who knows any user id (exposed in every avatar URL) can GET the page (getting a CSRF token) and set a new password for **any** user, including admins, and also re-activates `disactive` users. Rewrite: replace with a one-time, expiring, hashed reset token (or admin-issued temporary password + forced change after a real login); only for `unregistered`.

### 2.12 Google OAuth — `GET /login/google`, `GET /auth/google`
Entry: `noppakao/web/views/accounts.py:142-187`; `noppakao/web/oauth2.py:35-59,190-293`; config `noppakao/default_settings.py:11-20`. Button in `accounts/login.html:43`.

- G-R1: `/login/<name>` builds callback `/auth/<name>` with scheme from `X-Forwarded-Proto` (default http) and redirects to the provider. Only `google` is configured with credentials; `psu`/`engpsu` are registered without config; facebook/line not registered. Unknown name -> view returns None -> 500. `accounts.py:142-161`, `oauth2.py:283-293`.
- G-R2: Callback: `authorize_access_token()`; any exception -> redirect `/login` silently. Stores `session["oauth_provider"]`. `accounts.py:164-187`.
- G-R3: Userinfo = `token["userinfo"]` (OIDC id_token claims). `oauth2.py:192-193`.
- G-R4 Account resolution (`oauth2.py:234-256`):
  1. If userinfo has non-empty `email`: find user with **exact** email (case-sensitive).
  2. If no user found, or found user has empty `resources` (never OAuth-logged-in): call `create_user_google`:
     - looks up by email again; **if found, returns the existing local account unchanged** (silent account linking by email, no confirmation, `email_verified` not checked) (`oauth2.py:37-40`);
     - else creates: `username=email`, `email`, `first_name=given_name`, `last_name=family_name`, `picture_url=picture`, `status=active`, `password=b""`, roles default `["user"]`, `display_name=""` (`oauth2.py:42-51`).
  3. `login_user(user)`; `user.resources["google"] = userinfo`; `last_login_date=now`; save (`oauth2.py:258-262`).
  4. Inserts a **new** `oauth2_tokens` row every login (access/refresh token stored in plaintext; `expires` computed from `expires_in` as an epoch -> always 1970, bug) (`oauth2.py:264-273`).
  5. Redirect to `session["next"]` if set (never set anywhere) else `/` (which then forces `/setup_user` when display_name empty) (`oauth2.py:275-280`).
- G-R5: Status is **not** checked: a `disactive` user can complete Google login; `login_user` succeeds, but the user loader drops them on the next request (X-6), so they bounce to `/login` with no message. Fix: check status and show `"บัญชีถูกระงับ กรุณาติดต่อผู้ดูแลระบบ"`.
- G-R6: Unhandled failures (500): email longer than 64 chars (username max 64); missing `family_name`/`given_name` (required fields); email differing only by case from an existing account (new user created, or unique violation on username).
- G-R7: No domain restriction (any Google account may sign up). `update_token` is broken (`OAuth2Token(...).first()`), never exercised. `oauth2.py:19-29`.
- Fix in rewrite: require `email_verified=true`; normalize email lowercase; store provider + `sub` in an `oauth_accounts` table (link by `sub`, not by email on later logins); decide on auto-link policy (open question); fall back `last_name` to `""`; derive a unique username; do not persist tokens unless needed (we only need identity); optional `hd=psu.ac.th` restriction (open question).

### 2.13 Organization membership — `GET/POST /organizations/change`, `GET /organizations/information`
Entry: `noppakao/web/views/organizations.py:23-47`; `ChangeOrganizationForm` `noppakao/web/forms/organizations.py:39-42`; templates `organizations/change.html`, `organizations/information.html`.
- ORG-R1: A user belongs to **at most one** organization (`User.organization`). Sources that set it: `/setup_user`, `/edit_user`, `/organizations/change`. Users cannot leave an org (no "none" option) except via setup_user's initial "ไม่เลือก".
- ORG-R2: `/organizations/change`: select among **active** orgs (InputRequired + choice validation); preselects current; saves and redirects to `/organizations/information`.
- ORG-R3: `/organizations/information` shows org logo (or `/static/images/hacker.png`), org name (or `-`), "Change Organization" button; shows `?error=` text if present (`information.html:4-5`).
- ORG-R4: Public logo route `/organizations/<id>/logo_image/<filename>`: no auth; 500 if id unknown or org has no image. `organizations.py:50-58`. Fix: 404. `Organization.get_logo_url` falls back to `/static/images/learning.png` (`noppakao/models/organizations.py:26-34`).
- ORG-R5: If an org becomes non-active it disappears from choices; users already pointing at it keep the reference (no cascade). (No UI exists to deactivate an org, see ADM-ORG.)

### 2.14 `last_login_date`
- ACC-R27: Set on password login (`accounts.py:61`), Google login (`oauth2.py:261`), register (`accounts.py:106`), admin-create (`admin/accounts.py:144`). Model default = now. Not displayed anywhere in templates (grep). Port as `last_login_at`, set only on actual logins (fix: not on register/admin create).

### 2.15 User status lifecycle
`active` -> (admin delete) `disactive` -> (admin recover) `unregistered` + password `admin` -> (setup_password) `active`.
- Login matrix: active = ok; disactive = blocked message; unregistered = must set password (ACC-R11).
- Session: only active users stay logged in (X-6).

### 2.16 Admin bootstrap scripts
- BOOT-R1 `scripts/init-admin.py`: connects to db `noppakaodb` (host = argv[1] or localhost); prompts password twice via getpass (non-empty, must match). If a user with username `admin` exists -> reset its password only; else create `username=admin, first_name=admin, last_name=system, status=active, phone_number=1234567890, email=admin@example.com, roles=["user","admin"]`. `scripts/init-admin.py:11-63`. **port as-is** as a CLI (`bun run admin:init`), reading password from prompt or env.
- BOOT-R2 `scripts/mock-data.py`: dev seed; admin password hardcoded `p@ssw0rd`, 3 orgs `School 1..3` (`description="รายละเอียด N"`), 10 users `user1..10`. `scripts/mock-data.py:11-63`. Port as dev-only seed; must refuse to run in production.
- BOOT-R3 `scripts/init-config.py`: creates level/EXP table (courses slice). `scripts/migrate_db_noppakao.py`: events `publish_date` -> `publish_started_date` migration (events slice).
- Note: the only way to become admin is the script or another admin editing roles (ADM-R4).

---

## 3. Admin: user management (`/admin/accounts`)

Entry: `noppakao/web/views/admin/accounts.py`; forms `FilterUserForm`, `AccountForm` (`noppakao/web/forms/accounts.py:93-104,135-139`); templates `admin/accounts/index.html`, `admin/accounts/create_edit.html`. Admin only.

- ADM-R1 List: all users (any status, incl. admins). Filter `?status=` (`""` All Status / active / disactive; `unregistered` not offered). `?search=` case-insensitive substring over display_name OR email OR phone_number (not username/name). 20 per page (PAG rules). Columns: #, display name, full name, email, phone, status dot, edit, delete. `admin/accounts.py:26-54`, `index.html:40-95`.
- ADM-R2 Create (`/admin/accounts/create`): fields display_name, username, password, confirm_password, roles (comma/newline separated tag list, de-duplicated, default `user`), first_name, last_name, email. Username/email taken -> `"This user is already in use"` / `"This email is already in use"`. Creates `status=active`.
  - **Bug (fix)**: `roles=[roles]` wraps the list -> list-of-list -> validation error 500; admin create is **broken** today (`admin/accounts.py:135,146`). Intended: `roles = parsed list`.
  - **Bug (fix)**: password is Optional; empty password -> bcrypt raises 500. Intended: required on create.
- ADM-R3 Edit (`/admin/accounts/<id>/edit`): username required-validator removed; uniqueness checked against other users (`id__ne`). Updates display_name, username, first/last, email, roles; password only if provided; `updated_date=now`. `admin/accounts.py:90-161`.
- ADM-R4 Roles are free text: admin can grant/revoke `admin` to anyone, including removing their own admin role. Fix in rewrite: roles from enum `user|admin` (+ `staff` if kept), forbid removing own admin / last admin.
- ADM-R5 Delete (`/<id>/delete`, GET): **soft** — `status="disactive"`; no confirmation server-side (UI modal "Delete User / Are you sure you want to delete <name>?"). Takes effect on target's next request (X-6). Admin can delete themselves. `admin/accounts.py:57-65`, `index.html:79-93`.
- ADM-R6 Recover (`/<id>/recover`, GET; **no UI link**): `status="unregistered"`, password reset to the literal **`admin`**. `admin/accounts.py:68-75`. Fix: generate a random temporary password or reset token shown once to the admin; never a constant.
- ADM-R7 `/admin/accounts/<id>/edit_user` (UpdateUserForm, populate_obj, renders `create_edit.html` on duplicate) is not linked from any template -> drop.
- No admin view of a user's organization/avatar/last login. Open question.

---

## 4. Admin: categories (`/admin/categories`)

Model `noppakao/models/categories.py:7-26`: `name` required, **unique**, max 50; `status` active|disactive (default active); `created_by`, `updated_by` (refs; `require=True` typo -> not enforced); `created_date`, `updated_date`.
Form: `CategoryForm` = name only (`noppakao/web/forms/categories.py:9-18`). Templates `admin/categories/index.html`, `create-edit.html`. Admin only.

- CAT-R1 List: all categories ordered by status (active first). Filters: `?status=` (`""` All / active / disactive), `?name=` case-insensitive substring. **No pagination.** Search form is GET without CSRF (X-8). `admin/categories.py:24-40`.
- CAT-R2 Create: name required, max 50. Sets created_by = updated_by = current admin. Redirect to list. `admin/categories.py:58-77`.
- CAT-R3 Uniqueness: enforced by Mongo unique index; whether the form shows a friendly error is **(verify)** (flask-mongoengine `model_form` may or may not add a Unique validator); otherwise duplicate -> 500. Rewrite: friendly error, case-insensitive unique on trimmed name.
- CAT-R4 Edit: rename only; sets updated_by. Status cannot be edited (excluded from form). `forms/categories.py:12`.
- CAT-R5 Delete (`/<id>/delete`, GET/POST, no CSRF): soft — `status="disactive"`. UI modal "Delete Category / Are you sure you want to delete <name>?". `admin/categories.py:80-88`, `index.html:76-88`.
- CAT-R6 **No recover route and no way to re-activate** a category in the UI. Fix in rewrite: add recover (open question confirms).
- CAT-R7 Effects of deactivation: removed from the challenge-form category choices (`admin/challenges.py:78`); existing challenges keep the reference and still show it; the challenge list's category filter is built from categories actually used by challenges (any status) (`admin/challenges.py:27-32`).
- Duplicate user-facing `/categories/*` blueprint (`noppakao/web/views/categories.py`) is broken/insecure (matrix 1b) -> drop.

---

## 5. Admin: challenges (`/admin/challenges`)

Model `noppakao/models/challenges.py:23-58`:
| Field | Rule |
|---|---|
| `name` | required, max 256 |
| `description` | text (rendered with `whitespace-pre-line`) |
| `category` | ref Category |
| `hard_level` | `easy|medium|hard` (optional) |
| `hint` | text |
| `answer` | required, max 512, **stored in plaintext** |
| `answer_type` | `flag` (default) or `plaintext` |
| `challenge_url` | string |
| `status` | active|disactive (default active) — **never changed by any view** |
| `created_by`, `updated_by`, `created_date`, `updated_date` | audit |

Form `ChallengeForm` (`noppakao/web/forms/challenges.py:7-60`): name, description, category (SelectField, InputRequired, choices = active categories), hard_level, hint, answer, answer_type, challenge_url, uploaded_file (multiple; label "File type (.zip)" but **no validators**).

- CH-R1 List (`GET /admin/challenges/`): all challenges (any status), optional `?search=` (trimmed, case-insensitive substring of name) AND `?category=<id>`. Category dropdown = `("", "All types")` + categories referenced by at least one challenge. Shows per-challenge active resources. No pagination. `admin/challenges.py:24-65`.
- CH-R2 Preview modal: description, `Example Submit: flag{Answer}` for non-plaintext, challenge URL link, file links (to `/challenges/<rid>/download_file`). The answer is **not embedded** in the page; check is done via `GET /api/challenge/<id>/check?answer=&flag_prefix=` (admin only): for `flag` type expected = `<prefix>{<answer>}` with prefix default `"flag"`; for `plaintext` expected = answer; constant-time compare; returns `{"correct": bool}`; records nothing. `admin/challenges/index.html:95-210`, `noppakao/web/views/api/challenges.py:11-52`. **port as-is** (use POST in rewrite).
- CH-R3 Answer matching in events (for the events slice): flag -> exact `event.flag_prefix + "{" + answer + "}"`; plaintext -> exact equality; case-sensitive, no trimming. `noppakao/models/events.py:392-400`.
- CH-R4 Create: on valid POST: new Challenge, created_by = updated_by = current admin, category = selected; saved; then each non-empty uploaded file -> new `ChallengeResource` (file in GridFS, filename + client content type, status active, created_by/updated_by). Redirect to list. `admin/challenges.py:91-114`.
- CH-R5 Edit: same form prefilled; on GET category preselected (`str(challenge.category.id)`). populate_obj overwrites all fields incl. answer; new files are **added** (existing files kept). `admin/challenges.py:75-114`.
  - Bugs (fix): unknown id -> GET renders an empty "create" form, POST 500; challenge with null category -> GET 500.
- CH-R6 **No delete / deactivate for challenges** in legacy (status never set). Open question: add soft delete in rewrite?
- CH-R7 `/api/challenge/<id>` returns full JSON incl. `answer` — admin only. **port as-is** (admin), never expose to users.
- Answer exposure check (non-admin): player pages render `challenge.answer_type` only (`templates/challenges/index.html:125`); answers are not returned by user APIs (`api/event_challenge.py` blanks `transaction.answer`, line 47). Risks: answers stored plaintext in DB (acceptable for CTF flags but restrict DB access; consider column-level encryption — open question); player flag submission is a **GET query string** (`views/events.py:247`) -> flags land in access logs/history: fix (POST) in events slice.
- **SEC-2 (high, fix)**: user blueprint `POST /challenges/create` and `POST /challenges/<id>/edit` (`noppakao/web/views/challenges.py:53-95`) are `login_required` only. A crafted multipart POST with no file part skips the broken `challenge_file` branch and saves -> **any logged-in player can create challenges or overwrite any challenge's answer**. Do not port.

### 5.1 Challenge files (`ChallengeResource`)
Model `noppakao/models/challenges.py:12-20`: `challenge` ref, `file` GridFS, `status`, audit fields.

- CF-R1 Upload page `GET/POST /admin/challenges/<id>/view_file_challenge` (`UploadChallengeFileForm`, multiple files, no type/size validation): lists active resources (challenge name, hard-level badge, filename, size in KB `length/1024` 2dp); POST adds each non-empty file as a new active resource and re-renders the same page (no redirect -> browser refresh re-uploads). `admin/challenges.py:117-150`, template `admin/challenges/view_file_challenge.html`.
- CF-R2 Delete file `POST /admin/challenges/<cid>/challenge_resource/<rid>/delete` (CSRF via `DeleteChallengeResourceForm`): 400 on bad CSRF; 404 if challenge missing or resource not (active and belonging to that challenge); soft delete `status="disactive"`; redirect to the challenge **edit** page. `admin/challenges.py:153-177`. UI: delete dialog on the edit page (`create_or_edit.html:100-115`). **Bug (fix)**: the view_file_challenge page links delete as GET `<a href>` -> 405 (`view_file_challenge.html:46-48`).
- CF-R3 No recover for files.
- CF-R4 Download `GET /challenges/<rid>/download_file[?event_id=]` (`noppakao/web/views/challenges.py:98-144`): login required; admin -> always; non-admin -> allowed only if some **active** EventChallenge for this challenge belongs to an event with `status=active` and `started_date <= now` (and, if `event_id` given, that event) and the user is a team member (team events, `User.check_team_event`) or has an EventRole (individual events, `User.check_join_event`); else 403; unknown -> 404. Streams with stored filename/content type.
  - Gaps (fix): resource `status` not checked (deactivated files still downloadable by id); event end date not checked (verify against events slice intent); MIME from client (X-11).
- CF-R5 Rewrite limits (new, since legacy has none): max file size (suggest 50 MB, configurable), allowed extensions configurable (default zip/tar.gz/txt/pcap/png/jpg/pdf?) — open question.

---

## 6. Admin: organizations (`/admin/organizations`)

Model `noppakao/models/organizations.py:9-34`: `name` required, min 4, max 255; `description`; `image` (GridFS ImageField); `status` default active; `created_by`, `last_updated_by`; `created_date`, `updated_date`.
Form `OrganizationForm` (`noppakao/web/forms/organizations.py:8-36`): name, description, uploaded_image (png/jpg/jpeg; `"You can use only jpg , png"`).

- ADM-ORG-R1 List: **active orgs only**, `?name=` case-insensitive substring (GET, no CSRF). Cards: logo, name, description, status, Edit. No pagination. `admin/organizations.py:23-32`, `admin/organizations/index.html:30-65`.
- ADM-ORG-R2 Create/edit: name 4..255 chars; image put/replace; created_by/last_updated_by on create, last_updated_by on edit. Redirect to list. `admin/organizations.py:35-81`. Names are **not unique**.
  - Bug (fix): unknown id on POST -> 500.
- ADM-ORG-R3 **No delete/deactivate/recover** for organizations (status never changes). Open question.
- ADM-ORG-R4 Admin logo route `/admin/organizations/<id>/logo_image/<filename>` (admin only) duplicates the public route; templates use the public one (`get_logo_url`). Merge.
- Note: the image field is `ImageField` (Pillow-validated) **(verify)** — invalid images may raise 500 on save.

---

## 7. Media / images (`/media`)

Model `noppakao/models/media.py:6-21`: `file` (GridFS collection `media`), `name`, `type` image|file, `ticket`/`breach` refs to models that **do not exist** (copied from another project), `is_encrypted` (default False), `ip_address`, `owner`, `status` (active|trash).

- MED-R1 Upload `POST /media/upload` (field `image`): login required, **no CSRF, no type/size validation server-side**; creates Media(type=image, owner=current user, ip from `X-Forwarded-For` or remote addr); returns `{"media_url": "/media/<id>/download/<filename>"}`. `views/media.py:61-85`. Used by the Quill editor (course sections/content) which enforces client-side only: image MIME, max 5 MB, messages `"อนุญาตให้เฉพาะรูปภาพเท่านั้น"`, `"รูปภาพต้องมีขนาดไม่เกิน 5 MB"`, `"เกิดข้อผิดพลาดในการอัปโหลดรูปภาพ"` (`templates/base/editor-renderer.html:40-80`). Course cover images also create Media rows (`views/admin/courses.py:87-100`).
- MED-R2 Download `GET /media/<id>/download/<filename>`: **no auth** (`acl.allow_download` commented out); 403 if filename does not match; unknown id -> 500. If `is_encrypted`: calls `models.utils.EncryptedManager(owner_id, created_date)` which **does not exist** -> 500. Nothing ever sets `is_encrypted=True`, so in practice all media are plaintext. `views/media.py:31-58`.
- MED-R3 Trash/delete `GET /media/<id>/trash|delete`: owner or admin; trash = `status="trash"` (still downloadable), delete = hard delete; both redirect to `/media` which 500s (template missing). No CSRF. `views/media.py:88-124`.
- MED-R4 `EncryptedField` (`noppakao/web/forms/fields.py:44-61`) is an unused stub that always sets data to `b""`; no key, no cipher anywhere. **Encryption key handling: none exists.** Do not port; if encrypted media is wanted later, design it fresh (open question).
- Fix in rewrite: upload admin-only (only admins author course content), CSRF/same-site protected, server-side image sniff + 5 MB limit, store in object storage; download public is acceptable for images embedded in public course content (decide), with nosniff.

---

## 8. Soft delete / recover pattern (summary)

| Entity | Delete action | Recover | Who | Method/CSRF | Source |
|---|---|---|---|---|---|
| User | `status=disactive` | `status=unregistered`, password `admin` | admin | GET, no CSRF | `admin/accounts.py:57-75` |
| Category | `status=disactive` | none | admin | GET, no CSRF | `admin/categories.py:80-88` |
| Challenge | none | none | - | - | - |
| ChallengeResource | `status=disactive` | none | admin | POST + CSRF | `admin/challenges.py:153-177` |
| Organization | none | none | - | - | - |
| Team (other slice) | `status=disactive` | `status=active` | admin route; **any user** via `/teams/*` and `/admin/teams/<id>/recover` | GET, no CSRF | `admin/teams.py:103-120`, `teams.py:168-185` |
| EventChallenge (other slice) | `status=disactive` | none | admin | GET | `admin/events.py:303-311` |
| Media | `status=trash` / hard delete | none | owner/admin | GET | `media.py:88-124` |

Rewrite rule SD-R1: all deletes are soft (`status=inactive`, plus `deleted_at`, `deleted_by`), POST/DELETE with CSRF/same-site protection, admin-only unless stated; recover sets `status=active` (users: see ADM-R6). Lists for admins show all statuses with a status filter; non-admin queries only see `active`.

---

## 9. Pagination (`manage_pagination`, `get_paginate`)

Source `noppakao/web/views/paginations.py:6-37`, template `noppakao/web/templates/base/pagination.html`. Used by admin accounts (20/page), admin events (12/page), event transactions, course leaderboard (20/page).

- PAG-R1 `page` from `?page` (default 1); slice `[(page-1)*n, page*n)`. Non-integer page -> 500; page <= 0 -> wrong slice. Fix: clamp to >= 1, 400/clamp on garbage.
- PAG-R2 Page list (window 10, padding 3), with `max = ceil(total/n)`:
  - `max <= 10` -> `1..max`
  - `page <= 4` -> `1..10, "...", max`
  - `page >= max-3` -> `1, "...", max-9..max`
  - else -> `1, "...", page-3..page+3, "...", max`
- PAG-R3 Template: « disabled on page 1; "..." links jump to `(page+max)//2` (right) or `(page+1)//2` (left); links preserve `search` but **drop other filters** (e.g. `status`). Fix: preserve all query params. Row numbering continues across pages (`admin/accounts/index.html:46`).
- Rewrite: do counting/slicing in SQL (`LIMIT/OFFSET` + `COUNT`), not `len(queryset)`.

---

## 10. Audit fields (`create_update_information`)

- AUD-R1 `utils/updater_info.create_update_information(user, request, action)` builds `models.UpdateInformation(user, ip from X-Real-IP or remote addr, user_agent, created_date, action)` — but **`UpdateInformation` does not exist** and no model has `update_info`. Every caller crashes (`views/categories.py:46,77`, `views/upload_data.py:51,66`) and those routes are dead. Effective legacy audit = only `created_by` / `updated_by` (or `last_updated_by`) / `created_date` / `updated_date` on Category, Challenge, ChallengeResource, Organization. `noppakao/utils/updater_info.py:5-13`.
- Rewrite intent: every admin-managed table has `created_at, created_by, updated_at, updated_by` (set reliably, X-12); optionally an `audit_log(actor_id, action, entity, entity_id, ip, user_agent, at)` table reproducing the intended `create_update_information` fields (open question).

---

## 11. Top bugs / security holes (ranked)

| ID | Severity | Issue | Decision | Source |
|---|---|---|---|---|
| SEC-1 | Critical | Unauthenticated `setup_password` for any user id (ids public via avatar URLs) -> takeover of any account incl. admin | fix | `views/accounts.py:123-139` |
| SEC-2 | Critical | Missing admin checks: players can create/edit challenges incl. answers (`/challenges/create|edit`), attach event challenges (`/admin/events/<id>/create`), create course questions, delete course content; **anonymous** can reorder course content | fix (admin-only) | `views/challenges.py:53-95`, `views/admin/events.py:139-182`, `views/admin/courses.py:240-345` |
| SEC-3 | High | Default committed `SECRET_KEY` -> session forgery if not overridden | fix | `default_settings.py:5` |
| SEC-4 | High | Stored XSS via uploads served with client MIME from app origin; no size limits; media upload open to every user, no CSRF | fix | X-10, X-11, `views/media.py:61-85` |
| SEC-5 | High | Admin recover sets password to literal `admin` | fix | `views/admin/accounts.py:73` |
| SEC-6 | Medium | Google login silently links to any local account with the same email; `email_verified` unchecked; tokens stored plaintext | fix | `web/oauth2.py:37-40,264-273` |
| SEC-7 | Medium | State-changing GETs without CSRF (admin delete user/category, teams delete/recover by any user, media trash/delete, logout) | fix | section 8 |
| SEC-8 | Medium | Unauthenticated media download; challenge file download ignores resource status | fix | `views/media.py:31`, `views/challenges.py:101-104` |
| SEC-9 | Low | Flags submitted in GET query strings (logs) incl. admin preview check | fix | `views/events.py:247`, `api/challenges.py:44` |
| BUG-1 | High (functional) | Admin create user always 500 (`roles=[roles]`) | fix | `views/admin/accounts.py:146` |
| BUG-2 | Medium | change_password 500 for Google / legacy hashes | fix | `views/accounts.py:274` |
| BUG-3 | Medium | No recover for categories; no delete for challenges/orgs | decide | sections 4-6 |
| BUG-4 | Low | view_file_challenge delete link is GET on POST route (405); re-upload on refresh | fix | `view_file_challenge.html:46-48`, `admin/challenges.py:145` |
| BUG-5 | Low | Pagination drops `status` filter; bad `page` -> 500 | fix | PAG |
| BUG-6 | Low | Many unknown-id paths return 500 instead of 404 | fix | X-14 |

---

## 12. Thai / UI copy worth keeping

| Key | Text | Source |
|---|---|---|
| login.invalid | Username หรือ Passwords ไม่ถูกต้องกรุณากรอกใหม่ | `views/accounts.py:51` |
| login.suspended | บัญชีถูกระงับ กรุณาติดต่อผู้ดูแลระบบ | `views/accounts.py:57` |
| oauth.userNotFound | ไม่พบผู้ใช้งาน กรุณาลองใหม่อีกครั้ง | `web/oauth2.py:257` |
| password.mismatch | รหัสผ่านไม่ตรงกัน | `forms/accounts.py:88` |
| password.changed | รหัสผ่านใหม่ของคุณถูกตั้งค่าเรียบร้อยแล้ว | `views/accounts.py:280` (commented) |
| profile.firstName / lastName | ชื่อ / นามสกุล | `forms/accounts.py:122-123` |
| profile.phone | หมายเลขโทรศัพท์ | `forms/accounts.py:126` |
| phone.len | หมายเลขโทรศัพท์ต้องมี 10 หลัก | `forms/accounts.py:129` |
| phone.digits | กรุณากรอกเฉพาะตัวเลข 10 หลักเท่านั้น | `forms/accounts.py:130` |
| name.max | ความยาวสูงสุดไม่เกิน 128 ตัวอักษร | `forms/accounts.py:49` |
| org.none | ไม่เลือก | `views/accounts.py:231` |
| profile.history | ประวัติ / ลำดับ / กิจกรรม / วันที่ / สถานะ / สำเร็จ | `templates/accounts/index.html:62-79` |
| upload.imagesOnly | อนุญาตให้เฉพาะรูปภาพเท่านั้น | `templates/base/editor-renderer.html:55` |
| upload.tooLarge | รูปภาพต้องมีขนาดไม่เกิน {n} MB | `templates/base/editor-renderer.html:58` |
| upload.failed | เกิดข้อผิดพลาดในการอัปโหลดรูปภาพ | `templates/base/editor-renderer.html:79` |
English strings to keep (existing UX): "This user is already in use", "This email is already in use", "Can't use display name", "The current password is incorrect", "The new password and confirmation password do not match.", "You can use only jpg , png", "Upload user image (png or jpg) , Recommended image size: 250(px) x 230(px)", "Hacker name" (display_name label), "No Phone Number", "No Organization", "Delete User/Category — Are you sure you want to delete …?", "Search by display name, email, or phone", "Search by name", "All Status"/"All"/"All types", "Example Submit: flag{Answer}". Recommend Thai translations for the English ones (open question).

---

## 13. Acceptance tests (Given / When / Then)

Accounts
- ACC-T1 Given no user "alice", When POST /register with valid fields and matching passwords, Then a user exists with status active, roles [user], bcrypt password, and the response redirects to /login without a session.
- ACC-T2 Given user "alice" exists, When registering username "alice", Then error "This user is already in use" and no user is created.
- ACC-T3 Given email a@x.com exists, When registering with a@x.com and a new username, Then "This email is already in use".
- ACC-T4 Given confirm_password differs, When registering, Then validation error and no user.
- ACC-T5 Given active user alice/pw, When POST /login with alice/pw, Then session established, last_login_at updated, redirect /events (non-admin) or /admin/events (admin).
- ACC-T6 Given wrong password or unknown username, When logging in, Then "Username หรือ Passwords ไม่ถูกต้องกรุณากรอกใหม่" with identical response for both cases.
- ACC-T7 Given user status inactive with correct password, When logging in, Then "บัญชีถูกระงับ กรุณาติดต่อผู้ดูแลระบบ" and no session.
- ACC-T8 Given user status unregistered with correct temporary credential, When logging in, Then redirected to the set-password flow and no full session.
- ACC-T9 (fix) Given an attacker who knows an admin's user id, When they request the set-password endpoint without a valid one-time token, Then 403/404 and the password is unchanged.
- ACC-T10 Given a logged-in user, When an admin deactivates them, Then their next request is treated as anonymous.
- ACC-T11 Given a Google-only user (no password), When logging in with any password, Then login fails.
- ACC-T12 Given a logged-in user with empty display_name, When visiting /, Then redirected to /setup_user.
- ACC-T13 Given another user has display_name "neo", When setup_user submits "neo", Then "Can't use display name".
- ACC-T14 Given setup_user with organization "ไม่เลือก", When submitted with a unique display_name, Then display_name saved and organization unchanged.
- ACC-T15 Given phone "08123", When saving profile, Then "หมายเลขโทรศัพท์ต้องมี 10 หลัก"; Given "08x2345678", Then "กรุณากรอกเฉพาะตัวเลข 10 หลักเท่านั้น".
- ACC-T16 Given avatar file "a.gif", When saving profile, Then "You can use only jpg , png".
- ACC-T17 (fix) Given an avatar whose bytes are HTML but named a.png, When uploading, Then rejected (content sniff).
- ACC-T18 Given user U has an avatar, When anyone GETs /avatar/U/anything.png, Then the image is returned; Given U has none or id is malformed, Then 404.
- ACC-T19 Given a logged-in user, When change_password with wrong current, Then "The current password is incorrect" and hash unchanged.
- ACC-T20 (fix) Given a Google-only user, When opening change password, Then no 500; a defined "no password set" path is shown.
- ACC-T21 Given anonymous, When GET /profile, /edit_user, /setup_user, /change_password, /organizations/change, Then redirect to /login.

Google OAuth
- G-T1 Given no user with email g@psu.ac.th, When Google callback returns verified email g@psu.ac.th, given_name, family_name, Then a user is created with username=email, empty password, roles [user], status active, and the user lands on /setup_user.
- G-T2 Given an existing password user with the same email and no OAuth link, When Google callback succeeds, Then (per open question Q1) legacy behavior: logged in as that existing user and provider link recorded.
- G-T3 Given an inactive user, When Google callback succeeds, Then login refused with the suspended message (fix).
- G-T4 (fix) Given `email_verified=false`, When callback, Then login refused.
- G-T5 Given provider error on callback, When /auth/google fails, Then redirect /login without session.
- G-T6 (fix) Given Google profile without family_name, When callback, Then user created with empty last name (no 500).

Organization membership
- ORG-T1 Given active orgs A,B and inactive C, When opening /organizations/change, Then only A,B are options and the current org is preselected.
- ORG-T2 Given a crafted POST with org C (inactive), Then validation error.
- ORG-T3 Given user in A, When choosing B, Then user.organization = B and redirect to /organizations/information showing B.
- ORG-T4 Given an org without logo, Then UI shows the default image; public logo route returns 404 (fix) not 500.

Admin users
- ADM-T1 Given non-admin U, When GET any /admin/* route, Then 403; anonymous -> 403 (legacy) or login redirect (decide).
- ADM-T2 Given 45 users, When admin opens page 3, Then 5 rows numbered 41-45 and page list [1,2,3].
- ADM-T3 Given search "081", Then users whose display_name, email or phone contains "081" (case-insensitive) are listed.
- ADM-T4 (fix) Given admin creates user with roles "user, admin", Then user saved with roles [user, admin] (legacy 500s).
- ADM-T5 Given admin edits user and leaves password blank, Then password unchanged; with a password, Then re-hashed.
- ADM-T6 Given admin edits user's email to another user's email, Then "This email is already in use".
- ADM-T7 Given admin deletes user U (POST in rewrite), Then U.status = inactive and U cannot log in.
- ADM-T8 (fix) Given admin recovers U, Then U.status = unregistered and a random one-time credential is issued (not "admin").
- ADM-T9 (fix) Given the only admin, When they remove their own admin role or delete themselves, Then refused.

Categories
- CAT-T1 Given admin, When creating "Web", Then category active with created_by/updated_by = admin.
- CAT-T2 Given "Web" exists, When creating "Web" (or "web" in rewrite), Then friendly duplicate error (no 500).
- CAT-T3 Given a 51-char name, Then validation error.
- CAT-T4 Given categories active "Web" and inactive "Pwn", When filtering status=disactive, Then only "Pwn"; name=we -> only "Web"; default order active first.
- CAT-T5 Given admin deletes "Web", Then status inactive, it disappears from the challenge form category list, and existing challenges still show "Web".
- CAT-T6 (new) Given inactive "Pwn", When admin recovers it, Then status active.

Challenges
- CH-T1 Given admin and active category, When creating a challenge with name, answer "abc", answer_type flag and two files, Then challenge saved and two active resources linked.
- CH-T2 Given answer of 513 chars or name of 257 chars, Then validation error.
- CH-T3 Given a challenge with answer "abc" type flag, When admin checks "flag{abc}" via preview, Then correct=true; "flag{ABC}" -> false; with flag_prefix "psu" and "psu{abc}" -> true.
- CH-T4 Given plaintext answer "42", When checking "42" -> true, " 42" -> false.
- CH-T5 Given non-admin, When calling the challenge JSON / check API, Then 403, and no player-facing response contains `answer`.
- CH-T6 Given a non-admin logged-in user, When POSTing to any challenge create/edit endpoint, Then 403 (fix SEC-2).
- CH-T7 Given search "sql" and category Web, Then only challenges whose name contains "sql" (case-insensitive) in Web are listed; category dropdown lists only categories used by challenges.
- CH-T8 Given edit with no new files, Then existing resources are unchanged; with a new file, Then it is added.

Challenge files
- CF-T1 Given admin uploads 2 files on the file page, Then both listed with filename and KB size.
- CF-T2 Given admin deletes a resource via POST with CSRF, Then status inactive and it disappears from lists; without CSRF -> 400.
- CF-T3 Given resource of challenge X and a different challenge id in the URL, When deleting, Then 404.
- CF-T4 Given player P on team T in active team event E (started) that contains challenge X, When downloading X's resource, Then file returned; Given E not started, or P not in a team, or EventChallenge inactive, Then 403.
- CF-T5 (fix) Given a deactivated resource, When a player downloads it by id, Then 404.
- CF-T6 Given admin, When downloading any resource, Then allowed regardless of events.

Organizations
- ADM-ORG-T1 Given name "abc" (3 chars), Then validation error; "PSU1" ok.
- ADM-ORG-T2 Given logo "logo.bmp", Then "You can use only jpg , png".
- ADM-ORG-T3 Given edit with a new logo, Then logo replaced and last_updated_by = admin.
- ADM-ORG-T4 Given search "psu", Then only active orgs whose name contains "psu".

Media
- MED-T1 (fix) Given non-admin, When POST media upload, Then 403.
- MED-T2 Given admin uploads a 6 MB image, Then rejected server-side; a 1 MB PNG -> returns media_url that serves the image with nosniff.
- MED-T3 Given media id with a different filename segment, When downloading, Then 403/404.

Pagination
- PAG-T1 Given 200 rows at 20/page (max 10), Then page list = 1..10.
- PAG-T2 Given max 30: page 2 -> [1..10, "...", 30]; page 15 -> [1, "...", 12..18, "...", 30]; page 29 -> [1, "...", 21..30].
- PAG-T3 (fix) Given ?page=abc or ?page=0, Then page 1 (no 500), and pagination links keep status/search filters.

Permission matrix
- PERM-T1 For every row of section 1, a table-driven test asserts A/U/Ad outcomes using the "Rewrite intent" column.

---

## 14. Open questions

1. Google account linking: keep auto-link by email (legacy) or require login-then-link? Restrict to `@psu.ac.th` / `hd` claim?
2. Should registration with username/password remain, or Google-only for students? Should display_name be unique at registration and profile edit too (legacy only checks at setup_user)?
3. Password policy (min length; legacy has none) and reset flow: admin-issued temporary password vs emailed reset link (no email infrastructure exists in legacy).
4. Is `staff` a real role in the new system? Any staff-only permissions?
5. Add recover for categories, and delete/recover for challenges and organizations (legacy has none)? What happens to challenges in an inactive category?
6. Challenge file limits: max size and allowed types (legacy label says ".zip" but accepts anything).
7. Encrypt challenge answers at rest? (legacy plaintext; `EncryptedField`/`EncryptedManager` are non-functional stubs with no key).
8. Media: should course images be publicly downloadable (as legacy) or login-only? Keep per-user ownership/trash semantics?
9. Should `/dashboard/<event_id>/publish_dashboard` stay public (scoreboard projector)?
10. Anonymous on admin routes: 403 (legacy) or redirect to login?
11. Profile "ประวัติ" history table: build from real course/event activity or drop?
12. Users with an organization that later becomes inactive: keep, clear, or force re-choose?
13. Audit: are `created_by/updated_by` enough, or do we want an `audit_log` with IP/user-agent (the intent of `create_update_information`)?
14. Should admins see/edit a user's organization, avatar, last login in the admin user screen (not available in legacy)?
15. Migration: are there existing users with Werkzeug (non-bcrypt) hashes in production? (Determines whether ACC-R2 fallback must ship.)
