# Spec: Learn & Courses (learner + admin)

Source of truth: legacy Flask/MongoDB app `noppakao` (read-only). This spec describes **what the legacy code actually does**, then marks what to port as-is and what to fix.

Path abbreviations used in citations (all relative to `noppakao/noppakao/`):

| Abbrev | File |
|---|---|
| `m/course.py` | `models/course.py` (Course, CourseType, CourseContent, TransactionCourse) |
| `m/users.py` | `models/users.py` (User.get_course_progress, get_course_streak, EnrollCourse) |
| `m/config.py` | `models/config.py` (LevelConfig) |
| `m/challenges.py` | `models/challenges.py` (Challenge) |
| `v/courses.py` | `web/views/courses.py` (learner blueprint `course`, prefix `/course`) |
| `v/api/courses.py` | `web/views/api/courses.py` (blueprint `courses`, mounted under `/api` → `/api/courses`) |
| `v/admin/courses.py` | `web/views/admin/courses.py` (blueprint `admin.courses`, prefix `/admin/courses`) |
| `f/courses.py` | `web/forms/courses.py` |
| `t/...` | `web/templates/...` |
| `scripts/init-config.py` | repo-root `scripts/init-config.py` (seeds the EXP table) |

Important correction to the brief: course **section content is NOT markdown**. It is HTML produced by a Quill rich-text editor (`t/base/editor-renderer.html:122-145`), stored raw in `CourseContent.content` and rendered with `| safe` (`t/courses/content.html:143`).

The learner UI copy is English; the admin form labels are Thai.

---

## 0. Data model (legacy)

### `course` (Course), `m/course.py:10-40`
| Field | Type | Notes |
|---|---|---|
| name | string | required only by the form (`f/courses.py:103`) |
| description | string | required by the form (`f/courses.py:104`) |
| level | string | free text, e.g. "Beginner". Required by the form (`f/courses.py:107`). It has **no link** to the user level system. |
| owner | ref User, required | The form only offers users with role `admin` (`v/admin/courses.py:62-65`). Nothing reads it for permissions. |
| type | ref CourseType, required | |
| cover_image | ref Media | Image in GridFS. Fallback is `static/images/example-course-thumbnail.jpg` (`m/course.py:31-40`). |
| created_by / updated_by | ref User, required | |
| created_date / updated_date | datetime | `auto_now=True` is **not a mongoengine feature**. It is stored as an unused attribute, so updated_date never auto-updates (believed; verify). |
| status | `active` \| `disactive` (sic), default active | No UI or route changes a course's status (the form excludes it, `f/courses.py:11`). |

### `course_type` (CourseType), `m/course.py:43-52`
name, created_date, updated_date, status (`active`/`disactive`).

### `course_content` (CourseContent), `m/course.py:55-109`
| Field | Notes |
|---|---|
| course | ref Course, required |
| type | `header` \| `section` \| `question`. **`header` is never created by any route.** `CourseHeaderForm` exists (`f/courses.py:143`) but is unused, so it is dead code. |
| exp_ | int. EXP awarded on completion. Required and non-zero in forms (DataRequired on an IntegerField rejects 0, `f/courses.py:127,140`). Negative values are accepted. |
| index | int, 1-based position in the course. Deleted rows get `-1`. |
| header | string, required (title) |
| header_description | string (subtitle). Required by forms. |
| header_image | ref Media (banner) |
| content | string, Quill HTML (only for sections) |
| course_question | ref Challenge (only for questions) |
| created_by, updated_by, updated_date, create_date (sic), status | |

### `transaction_course` (TransactionCourse), `m/course.py:112-125`
type (`section`/`question`), course, course_content, course_question (ref Challenge, questions only), created_by (User), create_date, result (`success`/`failed`, default success), status (default active). **This collection is the completion and EXP ledger.** No EXP is stored on the user.

### `enroll_course` (EnrollCourse), `m/users.py:253-263`
user, course, index (int, default **1**: the learner's current/last page), created_date, updated_date, last_accessed (`auto_now` is a no-op, see above, so it equals the enrol time), status.

### `configs` (LevelConfig), `m/config.py:4-13`
config_id (unique, default `"level_config"`), level_exp_table (dict). It is seeded by `scripts/init-config.py:6-19`, which **deletes all LevelConfig docs** and inserts `{"1":100,"2":200,"3":300,"4":400,"5":500}`. The code reads it with `LevelConfig.objects.first()` (`m/users.py:71`). The `__str__` method references non-existent fields, a dead bug (`m/config.py:16`).

### Unused
`User.enrolled_course` (`m/users.py:33`) is never read or written, so drop it.

---

## 1. Course catalog (learner)

### 1.1 Entry points
- `GET /course/` → `v/courses.py:26-63` `index`, template `t/courses/index.html`, form `CourseSearchForm` (`f/courses.py:97-99`).
- Sidebar items "Dashboard", "Courses" and "Leaderboard" (`t/base/sidebar-user.html:18-40`). Admins get a "Switch to User View" link to `/course/dashboard` (`t/base/sidebar-admin.html:98`, `t/base/sidebar.html:77`).

### 1.2 Who
Any logged-in user (`@login_required`, `v/courses.py:27`). Anonymous users are redirected to login (`web/acl.py:46-53`).

### 1.3 Behavior
- R1.1: The list shows `Course.status == "active"` only, sorted by `name` ascending (`v/courses.py:37`). CourseType status is **not** checked, so courses of a deactivated type still show.
- R1.2: The query param `name` does a case-insensitive substring match on `name` OR `description` (`v/courses.py:44-48`).
- R1.3: The query param `enrollment` takes `all` | `enrolled` | `not_enrolled` (`v/courses.py:31-35, 49-54`). "Enrolled" means any EnrollCourse row for the user, **of any status** (`v/courses.py:38`).
- R1.4: The card shows the cover image (or the fallback), a type badge (`course.type.name`), the name and the first 100 characters of the description with "..." if longer (`t/courses/index.html:5-20`).
- R1.5: A course the user has not enrolled in shows an "Enroll" button that POSTs to `/course/enroll/<id>`. An enrolled course shows an "Enrolled" button that GETs `/course/<id>/content`, which resumes at the saved index (`t/courses/index.html:22-31`).
- R1.6: The search form has Search and Clear buttons. Clear resets both fields and submits (`t/courses/index.html:47-54`).
- The catalog has no pagination and no filter by type or level.

### 1.4 Data
Reads course, course_type, enroll_course.

---

## 2. Course detail page

- `GET /course/<course_id>` → `v/courses.py:66-72` renders `t/courses/detail.html`, **which is an empty template** (`t/courses/detail.html:1-4`).
- The breadcrumb in the player links here (`t/courses/content.html:24`). Several redirects also land here: content not found (`v/courses.py:111-112, 349-350`).
- **BUG (fix in rewrite):** learners land on a blank page. Recommendation: build a real detail page with the description, level, type, outline (headers + exp + completed state), total EXP, and an Enroll/Continue CTA. Until a product decision is made, at minimum redirect to the player or the catalog.

---

## 3. Enroll

### 3.1 Entry point
`POST /course/enroll/<course_id>` → `v/courses.py:255-271`. There is no CSRF token in the form (`t/courses/index.html:23`).

### 3.2 Who
Any logged-in user. There is no role or owner restriction.

### 3.3 Behavior
- R3.1: `Course.objects.get(id)` is used (`v/courses.py:258`). A missing or invalid id raises an exception (500), so the `if not course` guard is dead.
- R3.2: If an **active** EnrollCourse already exists for (user, course), the user is redirected to the catalog and nothing is created (`v/courses.py:262-263`).
- R3.3: Otherwise the code creates `EnrollCourse(user, course)` with index=1, status=active and timestamps set to now (`v/courses.py:265-269`).
- R3.4: The user is redirected to `/course/?course_id=<id>`. The extra query param is meaningless (`v/courses.py:271`). The user is **not** taken into the course.
- R3.5: Course status is not checked, so a crafted POST can enrol in an inactive course.
- There is no unenrol route.

### 3.4 Data
Writes enroll_course.

### 3.5 Issues
- No uniqueness constraint, so concurrent POSTs can create duplicates. **Fix:** add a unique (user_id, course_id) constraint.
- Enrolment in an inactive or missing course. **Fix:** return 404 for missing courses and reject inactive ones.
- Redirect target: port as-is or go straight to the player (open question Q3).

---

## 4. Course player

### 4.1 Entry points
- `GET /course/<course_id>/content` and `GET /course/<course_id>/content/<page_id>` → `v/courses.py:75-159`, template `t/courses/content.html`.
- Query param `dialog_state=fail|success` shows a modal (`t/courses/content.html:9-18`, `t/components/dialog_state.html`).

### 4.2 Who
A logged-in user **with an EnrollCourse row** for the course. The check ignores the enrolment's status (`v/courses.py:84-86, 92-93`). Course status is not checked, so an enrolled user can still play an inactive course.

### 4.3 Behavior, step by step
1. The course is loaded. If it is not found, redirect to `/course/` (`v/courses.py:79-81`). An invalid ObjectId gives a 500.
2. Active contents are loaded, ordered by `index` (`v/courses.py:88-90`).
3. If the user is not enrolled, redirect to `/course/` (`v/courses.py:92-93`).
4. If there is no `page_id`, use `enroll.index`. This is the resume behavior (`v/courses.py:96-97`).
5. **R4.1 Progress pointer:** `enroll.index = int(page_id)` is saved on *every* view, before checking that the page exists (`v/courses.py:100-102`). A non-integer `page_id` gives a 500.
6. The current content is looked up as `CourseContent(course, index=page_id).first()`. **The status filter is missing** (`v/courses.py:105-107`). If nothing is found, redirect to the empty detail page (`v/courses.py:111-112`). The bad index stays saved, so "Continue" now always lands on a blank page.
7. **R4.2 Per-course progress:** for each active content, add `exp_` to `course.total_exp`. If any `result=success` transaction exists for (course, content, user), add it to `current_exp` and mark `is_completed` (`v/courses.py:118-136`). A content with `exp_ = None` gives a TypeError.
8. **R4.3 Auto-complete last page:** if `current_content.index == len(contents)` AND `completed_count == len(contents) - 1`, insert `TransactionCourse(type="section", result="success")` for the current content (`v/courses.py:140-149`). This happens because the last page has no "Next" button. See bugs B1 and B2.
9. Render:
   - Header banner: `header_image` or the fallback thumbnail, `header` and `header_description`, `"{exp_} xp"`, and a progress bar of `current_exp / total_exp` for the course (`t/courses/content.html:30-55`).
   - **Section:** the Quill HTML `content` is rendered unescaped (`t/courses/content.html:140-146`).
   - **Question:** shows the linked Challenge's `description`. If `answer_type != 'plaintext'` it shows `Example Submit: {flag_prefix}{Answer}`. `Challenge` has no `flag_prefix` field, so this renders as "Example Submit: {Answer}" (`t/courses/content.html:62-67`). It also shows `challenge_url` as a link and the active ChallengeResource files with size in KB (`t/courses/content.html:69-96`). A "Show hint" button calls `/api/courses/<challenge_id>` after a 1 s delay (`t/courses/content.html:98-120, 192-222`).
   - If the question is already solved (a type=`question`, result=`success` transaction exists, `m/course.py:87-98`), it shows a **disabled input pre-filled with the correct answer** (`t/courses/content.html:122-126`). Otherwise it shows the answer form (GET) (`t/courses/content.html:128-135`).
   - Navigation: "Previous" appears if index > 1. "Next" appears if `index < len(contents)` and links to `/course/<id>/complete/<index>` (`t/courses/content.html:147-157`).
   - Outline sidebar: every active content in order, with a check icon when completed and a bold title for the current page. **Every item is clickable** (`t/courses/content.html:164-181`).

### 4.4 Skipping ahead
- R4.4: **A learner can skip ahead freely.** Any page is reachable through the outline or the URL. "Next" on a question page skips it without requiring an answer (`v/courses.py:354-362`). There is no sequential gating anywhere.

### 4.5 Data
Reads course, course_content, transaction_course, challenges and challenge_resources. Writes enroll_course.index (every view) and transaction_course (auto-complete).

---

## 5. Completing a section ("Next")

### 5.1 Entry point
`GET /course/<course_id>/complete/<page_id>` → `v/courses.py:341-393`.

### 5.2 Who
Any logged-in user. **Enrolment is NOT checked.**

### 5.3 Behavior
- R5.1: Content is looked up by (course, index=page_id) with no status filter. If none is found, redirect to the detail page (`v/courses.py:345-350`).
- R5.2: For a `question` page, redirect to page_id+1 and write nothing (`v/courses.py:355-362`).
- R5.3: For a section that already has a success transaction for (course, content, user), redirect to the next page and write nothing. Completion is idempotent here (`v/courses.py:364-378`).
- R5.4: Otherwise insert `TransactionCourse(type="section", result="success")` and redirect to `page_id + 1` (`v/courses.py:379-393`). **EXP = that content's `exp_`**, counted once by the progress views, but see the total-EXP aggregate in §7.
- Completion is a GET with a side effect, so it can be triggered by CSRF (for example an `<img>` tag).

---

## 6. Answering a course question

### 6.1 Entry point
`GET|POST /course/<course_id>/course_refs/<page_id>/submit_challenge?answer=...` → `v/courses.py:274-338`. The template uses GET, so **the answer travels in the URL** (`t/courses/content.html:128`).

### 6.2 Who
Any logged-in user. **Enrolment is NOT checked.**

### 6.3 Behavior
1. Content is looked up by (course, index=page_id) with no status filter. If none is found, `current_content.type` raises an AttributeError (500) (`v/courses.py:280-284`).
2. If the type is not `question`, redirect to the page with `dialog_state=fail` (`v/courses.py:284-292`).
3. If a success transaction of type `question` already exists for this user, redirect to the page with no dialog and no new row (`v/courses.py:294-305`). **Repeat completion awards nothing.**
4. **R6.1 Answer check:** `answer == challenge.answer`. The comparison is exact, case-sensitive and does not trim. It does **not** wrap the answer in a flag prefix, unlike events, where `flag` type is compared to `prefix{answer}` (`models/events.py:392-402`). So for course questions the learner must type the bare inner value, whatever `answer_type` is (`v/courses.py:316`).
5. Correct: insert `TransactionCourse(type="question", course_question=challenge, result="success")` and redirect with `dialog_state=success` (`v/courses.py:316-318, 331-338`).
6. **R6.2 Wrong answer:** insert the same row with `result="failed"` and redirect with `dialog_state=fail` (`v/courses.py:319-329`). There is **no penalty, no attempt limit, no rate limit and no lockout.** Failed rows give no EXP but **do count toward the daily streak** (§8.2). The submitted answer text is **not stored**.
7. The linked Challenge's own status is not checked, so a deactivated challenge still works in courses.

### 6.4 Hint API
`GET /api/courses/<challenge_id>` → `v/api/courses.py:12-17` returns `{"hint": challenge.hint}` for **any Challenge id**, to any logged-in user. There is no course link check and no cost. The client inserts the hint with `innerHTML` (`t/courses/content.html:212`). A missing id gives a 500.

### 6.5 Dialog copy (English, from `t/components/dialog_state.html`)
- Fail: "Sorry :(" / "Something went wrong, please try again!" / button "TRY AGAIN".
- Success: "Success!" / "You have successfully completed the challenge!" / button "OKAY" (with fireworks).
- The dialog is purely driven by the query string, so a crafted URL can show "Success" without solving.

---

## 7. EXP and level

### 7.1 EXP sources
EXP exists only as `CourseContent.exp_` summed over the user's `transaction_course` rows with `result="success"`. A section earns it via "Next" or the last-page auto-complete. A question earns it via a correct answer. Nothing else in this scope grants course EXP. CTF event scores are separate.

### 7.2 Total EXP (`User.get_course_progress`, `m/users.py:41-119`)
- R7.1: Aggregate over all of the user's transaction_course rows with `result="success"`, look up course_content, and sum `exp_` (`m/users.py:42-69`).
  - It **does not filter** transaction status, content status (deleted content still counts), course status, or **duplicates**. Every success row counts, so duplicate rows give duplicate EXP. Compare this with the per-course views, which count each content once (`v/courses.py:124-133`, `v/courses.py:179-190`). The two numbers can therefore disagree.
- R7.2: Level algorithm. `T = LevelConfig.first().level_exp_table` holds cumulative thresholds, and keys are iterated in **stored dict order**:
  - If there is no LevelConfig: return `{exp, level:0, current_exp_progress:0, total_exp_progress:100, percentage:0}` (`m/users.py:72-80`).
  - For each `(L, need)` in order, the first time `exp < need` gives `level = L-1`, `current = exp - T[L-1] (0 if missing)`, `span = need - T[L-1]` and `percentage = current/span*100` (`m/users.py:82-100`).
  - If exp ≥ every threshold: `level = len(T)`, `current = exp - T[len(T)]`, `span = 100` (hard-coded) and `percentage = current/100*100`, **which is unbounded and can exceed 100%** (`m/users.py:101-118`).
- With the seeded table `{1:100, 2:200, 3:300, 4:400, 5:500}`:

| Total EXP | Level | current/span | % |
|---|---|---|---|
| 0–99 | 0 | exp/100 | exp |
| 100–199 | 1 | (exp-100)/100 | … |
| 200–299 | 2 | | |
| 300–399 | 3 | | |
| 400–499 | 4 | | |
| ≥500 | 5 (cap) | (exp-500)/100 | can exceed 100% (e.g. 800 EXP → 300%) |

So threshold `T[L]` is the cumulative EXP needed to **reach** level L, levels start at 0, and the maximum level is the number of table entries.

### 7.3 Where displayed
- Learner Dashboard header: "Level {level}", "Exp: {exp}", and a progress bar of `current_exp_progress / total_exp_progress` (`t/courses/dashboard.html:56-67`).
- Leaderboard: "Level N" on the podium and the Level column. The "Exp" column is actually the **within-level percentage bar**, not the EXP number (`t/courses/leaderboard.html:21,38,57,84-85`).
- Nowhere else (not in the navbar or profile).

---

## 8. Learner dashboard (`GET /course/dashboard`)

### 8.1 Behavior (`v/courses.py:162-198`, `t/courses/dashboard.html`)
- R8.1: Lists the user's EnrollCourse rows with status active, ordered by `-last_accessed`. Because last_accessed never updates, **this is effectively newest enrolment first** (`v/courses.py:165-169`). Course status is not filtered.
- R8.2: Each card shows the cover, name, the description or "No description available.", a progress bar of current_exp/total_exp (same rule as R4.2, counted once per content), the type badge, and a "Continue" button that goes to `/course/<id>/content`, which resumes at enroll.index (`t/courses/dashboard.html:3-41`).
- R8.3: The header shows the static avatar `images/hacker.png` (not the user's avatar), "first last", the email, Level, Exp and the level progress bar (`t/courses/dashboard.html:49-67`).
- Copy: "Dashboard", "Continue your course", "Progress:", "Streak".

### 8.2 Streak (`User.get_course_streak`, `m/users.py:121-172`)
- R8.4: A day counts if the user has **any** active transaction_course row created that day (server-local `datetime.now()`), including **failed** answers and the auto-complete rows.
- If today has activity, count back from today. If not, but yesterday has, count back from yesterday. Otherwise return 0. The streak is the number of consecutive days.
- The UI shows a fire icon and N, greyed out at 0 (`t/courses/dashboard.html:70-79`).
- Implementation note: it runs one query per day, so cost is O(streak). In the rewrite, use one grouped query in the Asia/Bangkok timezone.

---

## 9. Leaderboard (`GET /course/leaderboard`, `v/courses.py:201-252`)
- R9.1: The population is users with `status=active` and without the `admin` role (`v/courses.py:204`).
- R9.2: Aggregate success transactions (no status filter, duplicates counted), sum `exp_`, sort by total_exp descending and then by the earliest transaction date ascending. The tiebreak is the *first ever* activity, not when the score was reached (`v/courses.py:207-230`).
- R9.3: **Users with zero success transactions are omitted.**
- R9.4: Each row shows `display_name` (may be blank, since it defaults to ""), the level and the percentage (`v/courses.py:236-246`). Page size is 20 (`v/courses.py:248`, `v/paginations.py:27-37`).
- R9.5: Page 1 shows a podium for ranks 1–3. The table shows only ranks > 3 (`t/courses/leaderboard.html:6-66, 79-80`).
- Performance: N+1. For each user it runs a User query plus a full `get_course_progress` aggregate.

---

## 10. Course images
`GET /course/<id>/image/<filename>?type=course_cover|course_content` → `v/courses.py:396-421`. Login is required. For `course_content` the `<id>` is a CourseContent id. Streams the GridFS file with its stored mimetype, or 404 if no image. A missing id gives a 500 (`objects.get`). `filename` is ignored; it exists only for cache busting.

---

## 11. Admin: courses CRUD

### 11.1 Entry points
| Route | View | Template |
|---|---|---|
| `GET /admin/courses/` | `index` `v/admin/courses.py:27-34` | `t/admin/courses/index.html` |
| `GET/POST /admin/courses/create` | `create_or_edit_course` `v/admin/courses.py:49-103` | `t/admin/courses/create_or_edit.html` |
| `GET/POST /admin/courses/<id>/edit` | same | same |
| `GET /admin/courses/<id>` (no trailing slash) | `course_detail` `v/admin/courses.py:40-46` | **`admin/courses/course_detail.html` does not exist, so it returns a 500.** It is dead, so drop it. |

### 11.2 Who
Role `admin` (`acl.roles_required("admin")`). Non-admins and anonymous users get 403 "You don't have permission." (`web/acl.py:18-37`).

### 11.3 Behavior
- R11.1: The index lists **all** courses (any status) with image, name, "type : X", description and status, plus buttons "Edit Course" and "Course Content". It also has "Create Course" and "Course Type" buttons (`t/admin/courses/index.html`).
- R11.2: Form fields and validation (`f/courses.py:102-114`):

| Field | Label (TH) | Rule |
|---|---|---|
| name | ชื่อ Course | required |
| description | รายละเอียด | required (textarea) |
| level | ระดับ | required, free text |
| owner | เจ้าของ Course | required select of **admin users only**, showing their full name (`v/admin/courses.py:62-65`) |
| type | ประเภท Course | required select of **all** course types, including deactivated ones (`v/admin/courses.py:67-70`) |
| cover_image | รูปภาพ Course | optional file. Only the first file is used. Saved as Media(type=image, owner=current admin, ip from X-Forwarded-For) (`v/admin/courses.py:82-99`). No mime or size validation. |

- R11.3: On create, set created_by. On every save, set updated_by. Redirect to the index (`v/admin/courses.py:58-60, 101-103`).
- R11.4: On a GET for edit, the selects are preselected with the current owner and type (`v/admin/courses.py:72-76`).
- There is no delete or deactivate for courses, and no way to set status.

### 11.4 Issues
- Edit with a non-existent id: `course` is None, so `course.owner` raises a 500 (`v/admin/courses.py:73-75`). **Fix:** return 404.
- **Suspected (verify by running legacy):** `populate_obj` copies the MultipleFileField list into the `cover_image` ReferenceField before the upload branch (`v/admin/courses.py:78`). If no new file is uploaded, the ReferenceField may get `[FileStorage('')]` and save may fail, or the image may be wiped. **Fix in rewrite:** leave the image unchanged when no file is sent.

---

## 12. Admin: course types CRUD

### 12.1 Entry points
- `GET /admin/courses/course_type` (`v/admin/courses.py:109-115`, `t/admin/courses/course_type_index.html`).
- `GET/POST /admin/courses/course_type/create` and `/course_type/<id>/edit` (`v/admin/courses.py:118-147`, `t/admin/courses/create_or_edit_course_type.html`).
- `POST /admin/courses/course_type/<id>/delete` (`v/admin/courses.py:150-164`).

### 12.2 Who
Admin.

### 12.3 Behavior
- R12.1: Field `name`, labelled "ชื่อประเภท Course", required (`f/courses.py:117-118`).
- R12.2: Uniqueness check: if any CourseType with the same name exists, re-render the form **silently** with no error shown (it only logs with `print`) (`v/admin/courses.py:138-143`). **Bug:** editing a type without changing its name matches itself, so you can't save. Matching is case-sensitive.
- R12.3: "Delete" **toggles** status active↔disactive and never deletes (`v/admin/courses.py:157-160`). The list shows a status dot. The confirm dialog wrongly says "Delete Category" (`t/admin/courses/course_type_index.html:59`).
- A deactivated type still appears in the course form and on catalog cards. Nothing reads it.

---

## 13. Admin: course content editor

### 13.1 Entry points
| Route | View | Auth |
|---|---|---|
| `GET /admin/courses/<id>/` (trailing slash) | `view` `v/admin/courses.py:170-184`, `t/admin/courses/view.html` | admin |
| `GET/POST /admin/courses/<id>/section/create`, `/section/<sid>/edit` | `create_or_edit_course_section` `v/admin/courses.py:187-237` | admin |
| `GET/POST /admin/courses/<id>/question/create`, `/question/edit/<qid>` | `create_or_edit_course_question` `v/admin/courses.py:240-278` | **NONE: no decorator** |
| `POST /admin/courses/<id>/section/<cid>/delete` | `delete_course_content` `v/admin/courses.py:281-303` | **NONE** |
| `POST /admin/courses/<id>/section/<cid>/up` | `move_content_up` `v/admin/courses.py:306-326` | **NONE** |
| `POST /admin/courses/<id>/section/<cid>/down` | `move_content_down` `v/admin/courses.py:329-349` | **NONE** |

### 13.2 Behavior
- R13.1: The content list shows active contents ordered by index. Each card shows "index: N", a badge "Section"/"Question", "{exp_} xp", header, description, and for questions the linked challenge name. Buttons are Edit, Move Up, Move Down and Delete (with a JS confirm "Are you sure you want to delete this section?" / "...this question?"). The top of the page has "Add Section" and "Add Question" buttons (`t/admin/courses/view.html`).
- R13.2 `process_content_index(course)`: the new index is (max index among **active** contents) + 1, or 1 if the course has none (`v/admin/courses.py:16-24`). An index is assigned only when the content has none (`v/admin/courses.py:231-232, 272-273`), so edits keep their position.
- R13.3 Section form (`f/courses.py:121-128`, `t/admin/courses/create_or_edit_course_section.html`):

| Field | Label | Rule |
|---|---|---|
| header | หัวข้อ Section | required |
| header_description | รายละเอียด Section | required |
| exp_ | ประสบการณ์ที่ได้รับ | required integer, non-zero |
| header_image | รูปภาพหัวข้อ Section | optional file, first file only, saved as Media |
| content | เนื้อหา | Quill rich-text HTML, optional |

  Images inside the content are uploaded inline through `POST /media/upload` (login only, not admin-only), which returns a `media_url`. Non-image files are rejected client-side with "อนุญาตให้เฉพาะรูปภาพเท่านั้น" (`t/base/editor-renderer.html:40-95`, `web/views/media.py:61-85`). The view forces `type="section"` and `course=course` (`v/admin/courses.py:203, 230`).
- R13.4 Question form (`f/courses.py:131-140`, `t/admin/courses/create_or_edit_course_question.html`):

| Field | Label | Rule |
|---|---|---|
| header | หัวข้อคำถาม | required |
| header_description | รายละเอียดคำถาม | required |
| course_question | คำถาม | required select of **all** Challenges (any status, including event-only ones), showing their names (`v/admin/courses.py:256-258`) |
| exp_ | ประสบการณ์ที่ได้รับ | required integer, non-zero |

  The question form has no header image. The view forces `type="question"`, sets `course` from the URL, and **overwrites `created_by` on every edit** (`v/admin/courses.py:267-276`).
- R13.5 Delete: set `index=-1` and `status="disactive"`, then renumber the remaining active contents to 1..n in index order (`v/admin/courses.py:291-301`). This is a soft delete. Learners' transactions for the deleted content remain and still count in total EXP and the leaderboard (R7.1), but not in per-course progress.
- R13.6 Move up/down: swap with the content at `index ± 1` in the same course. Status is not filtered. If there is no neighbour, nothing happens (`v/admin/courses.py:316-324, 339-347`).
- Both forms redirect to `/admin/courses/<id>/` after saving.

### 13.3 Issues
- **SECURITY (fix):** the question create/edit, delete, up and down routes have **no role check**. Any logged-in learner can create, delete or reorder content in any course. There is also no CSRF protection on the delete, up and down forms.
- Content id is not checked to belong to `course_id` in edit, delete, up or down. Delete renumbers the URL's course, not the content's own course. Question edit can **move** a content into another course while keeping its index, which creates duplicate indexes.
- The edit routes return a 500 when the id does not exist (`section` is None).
- Duplicate or gapped indexes break the player, which assumes `index == position` (`v/courses.py:140,149`, template "Next" logic).
- Reordering or deleting does not adjust `EnrollCourse.index`. A learner's resume pointer then points at different content, or past the end, which lands on the blank detail page.

---

## 14. Bugs and risks: consolidated list

| # | Bug | Where | Rec. |
|---|---|---|---|
| B1 | **EXP farming.** On the last page, with exactly len-1 contents complete, the auto-complete inserts a new success row on **every visit**. It does not check whether the last content is already complete. If the last content is done and an earlier one is not (possible because skipping is allowed), each reload of the last page adds `exp_` again to the total EXP and the leaderboard (R7.1 counts duplicates). | `v/courses.py:140-149`, `m/users.py:42-69` | **Fix:** unique (user, content) success, idempotent completion, aggregate DISTINCT content |
| B2 | If the last content is a **question**, the auto-complete marks it done (type=section) without an answer. `check_question` only looks at type=question, so the learner can then also answer it for a second award. | `v/courses.py:140-148`, `m/course.py:87-98` | **Fix:** never auto-complete questions |
| B3 | Learner-reachable admin routes with no role check (question CRUD, delete, reorder). | `v/admin/courses.py:240-349` | **Fix** |
| B4 | The complete and submit routes do not check enrolment, the course status or the content status. Unenrolled users can earn EXP. Completion is a GET, so it is CSRF-able. | `v/courses.py:274-393` | **Fix:** require enrolment, use POST |
| B5 | The hint API leaks the hint of **any** challenge, including live CTF event challenges, to any user. The hint is also injected with innerHTML (XSS if a hint contains HTML). | `v/api/courses.py:12-17`, `t/courses/content.html:212` | **Fix:** scope to course question content the user is enrolled in, render as text |
| B6 | A solved question shows the correct answer in the input. That is harmless to the solver, but answers are shared Challenge answers, which may also be used in events. | `t/courses/content.html:124` | Port as-is or hide (Q5) |
| B7 | Answers are sent by GET in the URL, so they end up in logs and history. | `t/courses/content.html:128` | **Fix:** POST |
| B8 | The flag hint "Example Submit: {Answer}" misleads, because the answer must be the bare value with no prefix or braces. | `t/courses/content.html:63-67`, `v/courses.py:316` | **Fix:** decide on a flag format (Q4) |
| B9 | The course detail page is blank, and the admin course_detail route gives a 500. | `t/courses/detail.html`, `v/admin/courses.py:40-46` | **Fix** |
| B10 | `enroll.index` is saved before validation, so an invalid page leaves a permanently broken "Continue". | `v/courses.py:100-112` | **Fix:** save only valid pages, clamp |
| B11 | Level percentage is unbounded at the max level (e.g. 300%), and `span=100` is hard-coded. | `m/users.py:101-118` | **Fix:** show 100% / "MAX" |
| B12 | The level algorithm depends on dict key order and string keys. The model default uses int keys. | `m/users.py:82`, `m/config.py:7-13` | **Fix:** sorted thresholds table |
| B13 | Total EXP counts deleted content and inactive courses. Per-course progress does not, so the two disagree. | `m/users.py:42-69` vs `v/courses.py:118-136` | Fix, after a decision (Q2) |
| B14 | `last_accessed` and `updated_date` never update (`auto_now` is not a mongoengine feature), so the dashboard order is effectively by enrolment time. | `m/users.py:260`, `v/courses.py:167` | **Fix:** update on each player view |
| B15 | The streak counts failed answers and uses server-local time. | `m/users.py:121-172` | Fix: decide (Q6), use Asia/Bangkok |
| B16 | Course type uniqueness blocks saving an unchanged name, and shows no error message. | `v/admin/courses.py:138-143` | **Fix:** exclude self, show an error |
| B17 | Section HTML is rendered `|safe`, a stored XSS vector (admin-authored). | `t/courses/content.html:143` | **Fix:** sanitize on save and render |
| B18 | Content does not check that it belongs to its course, and indexes can be duplicated or gapped. | `v/admin/courses.py` | **Fix:** unique (course_id, position), transactional reorder |
| B19 | Invalid or missing ObjectIds give 500s throughout (`objects.get`, None deref). | many | **Fix:** 404 |
| B20 | The leaderboard "Exp" column shows the level percentage, not EXP. Users with no activity are hidden. | `t/courses/leaderboard.html:74,85` | Q7 |
| B21 | The dashboard avatar is a hard-coded static image. | `t/courses/dashboard.html:49` | Fix: use the user avatar |
| B22 | The admin delete-type dialog says "Delete Category". | `t/admin/courses/course_type_index.html:59` | Fix the copy |
| B23 | Dead code: the `header` content type, `CourseHeaderForm`, `User.enrolled_course`, `CourseContentForm` (only instantiated, never submitted), `LevelConfig.__str__`. Duplicate editor JS includes in the player (`t/courses/content.html:187-226`). | | Drop |

Behaviors to **port as-is**: free navigation and skipping (unless Q1 says otherwise); unlimited retries with no penalty; idempotent completion of a section via Next; no EXP for a repeat question solve; soft-delete with renumbering; append-at-end indexing; resume at the last visited page; level semantics (cumulative thresholds, level 0 start, cap = table size); leaderboard sort (EXP desc, then earliest activity asc) and admin exclusion.

---

## 15. Thai UI copy worth keeping
From `f/courses.py` (admin labels):
- "ชื่อ Course", "รายละเอียด", "ระดับ", "เจ้าของ Course", "ประเภท Course", "รูปภาพ Course"
- "ชื่อประเภท Course"
- "หัวข้อ Section", "รายละเอียด Section", "รูปภาพหัวข้อ Section", "ประสบการณ์ที่ได้รับ", "เนื้อหา"
- "หัวข้อคำถาม", "รายละเอียดคำถาม", "คำถาม"
- Unused but defined: "หัวข้อ", "รูปภาพหัวข้อ"

From `t/base/editor-renderer.html`: "อนุญาตให้เฉพาะรูปภาพเท่านั้น" (only images are allowed).

The learner-side copy is English, so add a Thai translation in the rewrite: "Enroll", "Enrolled", "Continue", "Previous", "Next", "Submit", "Show hint", "Loading hint...", "Enter your answer...", "Outline", "Question", "Example Submit:", "Link URL:", "Files:", "Streak", "Continue your course", "Progress:", "No description available.", "Leaderboard", "Place/Name/Level/Exp", and the dialog strings in §6.5.

---

## 16. Acceptance tests (Given/When/Then)

Unless stated otherwise, the tests use the seeded level table `{1:100,2:200,3:300,4:400,5:500}`. They describe the **rewrite's** intended behavior: legacy behavior where it is ported as-is, and the fixed behavior where the spec says fix (marked [fix]).

**Catalog / enroll**
- T1. Given active courses "B" and "A" and an inactive course "C", when a learner opens the catalog, then they see A and B in that order and not C.
- T2. Given a course whose description contains "sql", when the learner searches `name=SQL`, then the course is listed (case-insensitive, matches the description).
- T3. Given the learner is enrolled in A only, when they filter `enrollment=not_enrolled`, then only the other active courses are shown.
- T4. Given a learner not enrolled in A, when they enrol, then an enrolment with index=1 exists and the card shows "Enrolled".
- T5. Given the learner is already enrolled in A, when they enrol again, then no second enrolment is created.
- T6 [fix]. Given an inactive or non-existent course, when a learner POSTs enrol, then the response is 404 or 4xx and no row is created.
- T7. Given an anonymous user, when they request any `/course/*` page, then they are redirected to login.

**Player / progress**
- T8. Given a learner enrolled in a course with 3 contents and enrollment.index=2, when they open the course with no page, then content #2 is shown.
- T9. Given a learner on page 3, when they leave and later click Continue, then page 3 is shown (resume).
- T10. Given a non-enrolled learner, when they open the player, then they are redirected to the catalog.
- T11. Given a learner on section #1 (exp 10) with no completion, when they click Next, then one success transaction exists for #1, they land on #2, and course progress is 10/total.
- T12. Given section #1 already completed, when they click Next again, then no new transaction is written.
- T13. Given contents #1..#3, when the learner opens #3 directly via the outline, then it renders. Skipping is allowed.
- T14. Given a question page #2 not yet answered, when the learner clicks Next, then they reach #3 and #2 stays incomplete.
- T15. Given a course where #1 and #2 are complete and #3 is the last content and a section, when the learner opens #3, then #3 is marked complete (auto-complete).
- T16 [fix B1]. Given #3 (last) is complete and #2 is not, when the learner reloads #3 ten times, then total EXP does not change.
- T17 [fix B2]. Given the last content is a question and all others are complete, when the learner opens it, then it is NOT auto-completed and no EXP is awarded until it is answered correctly.
- T18 [fix B10]. Given the course has 3 contents, when the learner requests page 9, then they are not left with enrollment.index=9 and Continue still opens a valid page.

**Questions**
- T19. Given question #2 linked to a challenge with answer `abc`, when the learner submits `abc`, then a success transaction is stored, the success dialog appears, and EXP increases by #2's exp_.
- T20. Given the same question, when the learner submits `ABC` or ` abc`, then a failed transaction is stored, the fail dialog appears, and EXP is unchanged.
- T21. Given the learner failed 5 times, when they submit `abc`, then it succeeds. There is no lockout and no penalty.
- T22. Given question #2 already solved, when the learner submits again, then no new transaction is created and EXP is unchanged.
- T23 [fix B4]. Given a learner not enrolled in the course, when they call submit or complete, then the response is 403 and no transaction is created.
- T24 [fix B5]. Given challenge X is not linked to any course content the learner is enrolled in, when they request its hint, then the response is 403 or 404.

**EXP / level**
- T25. Given total EXP 0, then the level is 0 and the bar is 0/100.
- T26. Given total EXP 150, then the level is 1 and progress is 50/100 (50%).
- T27. Given total EXP 499, then the level is 4 and progress is 99/100.
- T28. Given total EXP 500, then the level is 5 (max). [fix B11] The bar shows full or "MAX", never above 100%.
- T29. Given no level config exists, then level=0, progress 0/100, and EXP is still shown.
- T30. Given the dashboard, then it shows "Level N", "Exp: X", the level bar and each enrolled course's progress bar.

**Streak / leaderboard**
- T31. Given activity today, yesterday and 2 days ago, but not 3 days ago, then the streak is 3.
- T32. Given no activity today but activity yesterday and the day before, then the streak is 2.
- T33. Given no activity today or yesterday, then the streak is 0 and the icon is greyed.
- T34. Given users U1 (300 EXP, first activity day 2) and U2 (300 EXP, first activity day 1) and admin A (900 EXP), then the leaderboard order is U2, U1 and A is absent.
- T35. Given 25 ranked users, then page 1 shows the podium (1–3) and table rows 4–20, and page 2 shows rows 21–25 with no podium.

**Admin**
- T36. Given a non-admin learner, when they call any admin course route (including question create, delete, up and down), then the response is 403. [fix B3]
- T37. Given a course with 2 contents, when the admin adds a section, then it gets index 3.
- T38. Given contents 1,2,3, when the admin deletes #2, then the remaining contents are renumbered 1,2 and #2 is soft-deleted (status inactive).
- T39. Given contents 1,2, when the admin moves #2 up, then their indexes swap. When the admin moves #1 up, then nothing changes.
- T40. Given the section form with exp 0 or an empty header, when it is submitted, then validation fails.
- T41. Given type "Web" exists, when the admin creates another "Web", then it is rejected with a visible error. [fix B16] Editing "Web" without renaming it saves successfully.
- T42. Given an active type, when the admin clicks delete, then its status becomes inactive. Clicking again reactivates it.
- T43. Given the course edit form, when it is saved without a new cover image, then the existing cover is kept.
- T44. Given the question form, then the challenge select lists challenges by name and saving links the content to that challenge.

Counts: 60 numbered rules and findings (R1.1–R13.6 plus B1–B23) and 44 acceptance tests.

---

## 17. Open questions for the product owner
1. **Gating:** should learners be allowed to skip ahead (legacy: yes), or must content be completed in order? Should "Next" on an unanswered question be blocked?
2. **What counts for total EXP:** should EXP from deleted content or deactivated courses still count toward level and leaderboard (legacy: yes for the total, no for per-course progress)?
3. After enrolling, should the learner go straight into the course (legacy: back to the catalog)?
4. **Answer format for course questions:** use the bare answer (legacy), or `flag{...}` like events? Should comparison be case-insensitive or trimmed? Should course questions use their own question bank instead of reusing CTF event Challenges, given the answer and hint leakage risk?
5. After a question is solved, should the correct answer still be displayed?
6. **Streak:** should failed answers count as activity? Timezone is Asia/Bangkok?
7. **Leaderboard:** show the numeric EXP column? Include users with 0 EXP? Is the tiebreak "earliest first activity" intended, or should it be "reached the score first"?
8. **Level table:** keep only 5 levels (100/200/…/500 cumulative)? Should admins be able to edit it in the UI (legacy: script only)? What is shown at the max level?
9. Is `Course.level` (free text) meant to be a fixed enum (Beginner/Intermediate/Advanced)? Is `Course.owner` meant to grant edit rights to non-admin instructors (legacy: no effect)?
10. Do admins need to deactivate or delete courses (legacy: impossible), and should deactivated course types hide their courses?
11. What should the course detail page show (legacy: blank)?
12. Should hints cost EXP, and should first-solve or retry counts matter?
13. Do content reorders or deletes need to adjust learners' saved position and completion?
14. Should the dead `header` content type (banner-only page) be supported?
