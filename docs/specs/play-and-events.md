# Spec: CTF Play and Events (player + admin)

Source: legacy Flask/MongoDB app at `noppakao/noppakao/` (read-only). All `file:line` refs are relative to that package
(e.g. `web/views/events.py:241` = `noppakao/noppakao/web/views/events.py`).

Conventions used below:
- **R-xx** = business rule the rewrite must reproduce (unless marked "fix in rewrite").
- **B-xx** = legacy bug / security hole, each with a recommendation: **port as-is** or **fix in rewrite**.
- **T-xx** = acceptance test (Given/When/Then).
- "Admin" = global user role `admin` in `User.roles` (`models/users.py:29`). Checked via `acl.roles_required("admin")`
  (`web/acl.py:23-37`, unauthenticated or non-admin -> HTTP 403, body "You don't have permission." `web/acl.py:18-20`)
  or `current_user.has_roles("admin")` (`models/users.py:236-240`).
- "Logged in" = Flask-Login `@login_required`; unauthenticated -> redirect to `accounts.login` (`web/acl.py:46-53`).
  Only users with `status="active"` can be loaded as sessions (`web/acl.py:40-43`).
- All datetimes are **naive server local time** (`datetime.datetime.now()`); the container mounts host `/etc/localtime`
  (`docker-compose.yml:7,21`), i.e. Asia/Bangkok (UTC+7) in practice. No timezone is stored.
- Status enum everywhere is `["active", "disactive"]` (sic) (`models/events.py:7`).

---

## 0. Data model (collections and fields)

### `events` — `Event` (`models/events.py:12-35`)
| field | type | notes |
|---|---|---|
| code | string, required, **unique**, max 256 | join code typed by players (`:15`) |
| name | string, required, max 256 | |
| description | string | |
| type | `"solo" \| "team"`, required, default `solo` (`:9,18`) | |
| flag_prefix | string, required (`:20`) | e.g. `CoE` -> flags look like `CoE{...}` |
| started_date / ended_date | datetime, required | competition window |
| register_started_date / register_ended_date | datetime, required | registration (join + team management) window |
| publish_started_date / publish_ended_date | datetime, required | visibility window in event lists |
| status | `active`/`disactive`, default active | |
| created_by/created_date/updated_by/updated_date | audit | |

No date-order validation anywhere (start < end etc.). See B-20.

### `event_challenges` — `EventChallenge` (`models/events.py:375-390`)
Attaches a library `Challenge` to an `Event` with per-event scores.
| field | type | constraint |
|---|---|---|
| event | ref Event, required | |
| challenge | ref Challenge, required | |
| first_blood_score | int, default 0, **min 0** (`:380`) | |
| success_score | int, default 0, **min 0** (`:381`) | |
| hint_score | int, default 0, **max 0** (`:383`) — "ใส่ค่าติดลบไปเลย" (enter a negative value) | penalty |
| fail_score | int, default 0, **max 0** (`:384`) | penalty |
| status | active/disactive | soft delete |
No uniqueness on (event, challenge).

### `challenges` — `Challenge` (`models/challenges.py:23-42`) (library; CRUD is another spec)
Fields used here: `name`, `description`, `category` (ref Category), `hard_level` (`easy|medium|hard`), `hint` (string,
optional), `answer` (string, required, max 512, **stored plaintext** `:32`), `answer_type` (`flag|plaintext`, default
`flag` `:7,33`), `challenge_url`, `status`.

### `challenge_resources` — `ChallengeResource` (`models/challenges.py:12-20`)
`challenge` (ref), `file` (GridFS FileField), `status`.

### `teams` — `Team` (`models/teams.py:9-25`)
`event` (ref Event, optional), `name` (required, max 255), `organization` (string, unused here), `picture` (GridFS),
`members` (list of ref User), `status`, audit. `Team.get_score()` always returns 0 (`:27-28`, dead code).

### `transactions` — `Transaction` (`models/transactions.py:13-25`) — the score ledger
| field | values |
|---|---|
| type | `"hint" \| "answer"` (`:5-8`) |
| status | `"first_blood" \| "success" \| "fail" \| "hint"` (`:10`) |
| score | int, required — **snapshot** of the EventChallenge score at write time |
| event | ref Event (stored as plain ObjectId, not DBRef) |
| event_challenge | ref EventChallenge |
| answer | string, required — raw submitted answer ("" for hints) |
| team | ref Team, optional (set only in team events) |
| user | ref User, required |
| created_date | datetime, default now |
Score totals are always computed by aggregating this collection; nothing is denormalized onto users/teams.

### `event_roles` — `EventRole` (`models/events.py:454-467`)
`role` (`competitor|contributor`, default `competitor`), `event`, `user`, `status`, audit. No uniqueness on (event,user).
**Existence of any EventRole row for (user, event) = "user has joined the event"** (`User.check_join_event`,
`models/users.py:190-198`; ignores `role` and `status`).

### `event_competitors` — `EventCompetitor` (`models/events.py:361-372`)
`event`, `team`, `team_name`, status, audit. **Never written anywhere**; only read in dead code
(`web/views/events.py:145-146`, `web/views/teams.py:107-131`). Do not port (see Open questions).

---

## 1. Event lists

### 1.1 Player event list ("Choose a CTF Events")
1. Entry: `GET|POST /events/` -> `events.index` (`web/views/events.py:38-62`), template `web/templates/events/index.html`.
2. Who: logged in.
3. Behavior:
   - R-01 Admin gets **all** events (any status) (`events.py:44-45`); others get `status=active` AND
     `publish_started_date <= now <= publish_ended_date` (`events.py:47-51`).
   - Template has two tabs:
     - **"Joined Events"** (`index.html:8-76`): shows event if `status=="active"` AND user has joined
       (`check_join_event`) AND `publish_started_date < now < publish_ended_date` (strict, `index.html:12-14`).
       Card shows name, icon by type, date range (`started_date` .. `ended_date`; single date if equal; "dd - dd Mon YYYY"
       if same month) (`:26-40`).
       - Team event: "Challenge" button -> `/events/<id>/joiner` if joined and `now < ended_date` (`:43-51`).
       - Solo event: if `now < started_date` -> disabled "Coming Soon..." (`:52-55`); elif `now < ended_date` and
         `started_date < ended_date` -> "Challenge" button -> `/events/<id>/challenge` (`:56-64`).
       - Always a "Dashboard" button -> `/dashboard/<id>` (`:65-68`).
     - **"Available Events"** (`index.html:78-129`): event shown if `register_ended_date > now` AND active AND **not**
       joined AND strictly inside publish window. Shows registration date range.
       - If `register_started_date <= now <= register_ended_date`: form (GET) with text input `code`
         placeholder "Enter Code" and "Join" button -> `/events/<id>/join?code=...` (`:111-117`).
       - elif `now < register_started_date`: "Waiting the Competition." (`:118`).
       - else "Registration time has expired." (`:119-120`, unreachable because of the `register_ended_date > now` guard).
   - R-02 After registration closes, a not-joined event disappears from the list entirely (`index.html:82`).
   - R-03 After `publish_ended_date`, even joined events disappear from the player list (`index.html:14`).
   - `msg` query param is passed to the template (`events.py:53,57`) but **never rendered** (B-15).
4. Data read: events, event_roles (one query per card via `check_join_event`), unused `teams`/`users` queries
   ordered by non-existent `score` field (`events.py:41-42`).

### 1.2 Public dashboard list ("Dashboards Event List History")
1. Entry: `GET|POST /events/dashboards` -> `events.dashboards` (`events.py:19-35`), template `events/dashboards.html`.
2. Who: **anyone, no login** (no decorator).
3. Behavior: R-04 admin sees all `status=active` events; everyone else sees active events within publish window
   (inclusive). Ordered by `-started_date`. Each row: index, name, date(s), status badge: `Active` if
   `started <= now <= ended`, `Upcoming` if `now < started`, else `Ended` (`dashboards.html:44-50`); "view" ->
   `/dashboard/<id>/publish_dashboard`.
4. Admin event index links to it ("open in new tab") (`web/templates/admin/events/index.html:10`).

---

## 2. Joining an event (registration)

1. Entry: `GET|POST /events/<event_id>/join?code=<code>` -> `events.join` (`events.py:135-162`). Triggered by the
   Available-Events form (GET).
2. Who: logged in. Admin bypasses the window check.
3. Behavior:
   - R-05 Non-admin: if `now < register_started_date or now > register_ended_date` -> flash
     "Registration is not active for this event", redirect `/events/` (`events.py:140-143`). Bounds are **inclusive**.
   - R-06 If `event.code != code` (exact, **case-sensitive**, no trim) -> redirect `/events/?msg=Code mismatch`
     (`events.py:150-152`).
   - R-07 Else create `EventRole(event, user=current_user, role="competitor" (default), status="active")`,
     redirect `/events/?msg=Successfully joined` (`events.py:154-162`).
   - Joining is identical for solo and team events. In team events the player must additionally create/join a team
     (section 3) before the board opens.
4. Data: reads events; writes event_roles.
5. Bugs:
   - B-01 No "already joined" check and no unique index -> repeated calls create duplicate EventRole rows
     (`events.py:155-160`). **Fix in rewrite** (unique (event_id,user_id); idempotent join).
   - B-02 Event status and publish window are not checked; a user who knows the event id + code can join a
     `disactive` or unpublished event. **Fix in rewrite** (require active + published).
   - B-03 Join is a GET with the code in the URL (CSRF-able, code ends up in logs/history). **Fix in rewrite** (POST).
   - B-04 Unknown `event_id` -> `None.register_started_date` AttributeError -> 500 (`events.py:138-141`). **Fix** (404).
   - B-15 Success/mismatch messages are passed via `?msg=` which the template never shows; the user gets no feedback.
     **Fix in rewrite** (show toast).
   - Dead code: `EventCompetitor` lookup `events.py:145-146` result unused. Do not port.

---

## 3. Teams inside an event (team events)

### 3.1 Team lobby ("joiner")
1. Entry: `GET|POST /events/<event_id>/joiner` -> `events.joiner` (`events.py:65-75`), template `events/joiner.html`.
2. Who: logged in. **Does not require having joined the event** (B-05). Admin bypasses window.
3. Behavior:
   - R-08 Non-admin outside registration window -> flash "Registration is not active for this event", redirect
     `/events/` (`events.py:71-74`). Consequence: once registration ends, players cannot open the lobby; they reach
     the board only via the joiner's "Go To Challenge" before close or by direct URL `/events/<id>/challenge`.
   - Lists all `status=active` teams of the event with name, members' full names, logo (`joiner.html:28-72`).
   - Header (`joiner.html:8-25`): if user is in no team of this event -> "Create Team" button; else if
     `started_date <= now <= ended_date` -> "Go To Challenge"; else disabled "Waiting to Challenge...".
   - Per team card: if user has no team -> "Join Team" (confirm modal); if user is in this team -> "Leave Team"
     (confirm modal) and "Edit Team".
   - "In a team" check = `User.check_team_event` (`models/users.py:174-188`): any Team with event=E containing user,
     **status not filtered**.

### 3.2 Create / edit team
1. Entry: `GET|POST /events/<event_id>/team/create/` and `/events/<event_id>/team/<team_id>/edit` ->
   `events.create_or_edit_team` (`events.py:78-132`); form `TeamsEventForm` (`web/forms/teams.py:34-57`); template
   `events/create-or-edit-team.html`.
2. Who: logged in; admin bypasses window; edit requires being a member.
3. Behavior:
   - R-09 Non-admin outside registration window -> flash "Registration is not active for this event", redirect to
     joiner (`events.py:84-87`).
   - R-10 Edit: if current user not in `team.members` -> flash "You are not a member of this team", redirect joiner
     (`events.py:90-94`). Any member (not only creator) may edit.
   - Fields: `name` (required, max 255, label "Team name"), `uploaded_picture` (optional, extensions
     `png|jpg|jpeg`, error "You can use only jpg , png"; label "Upload team image (png or jpg) , Recommended image
     size: 250(px) x 230(px)") (`forms/teams.py:51-57`).
   - R-11 Create: new Team(name, event, members=[current_user], created_by=current_user, status active)
     (`events.py:110-115`). Edit: updates name and updated_by (`:106-109`). Picture put/replace in GridFS (`:117-129`).
   - Redirect to joiner.
   - R-12 **No member cap** for event teams (the "max 3" rule exists only on the legacy global `/teams` page,
     `web/views/teams.py:153-162`, which is not event-bound).
4. Bugs:
   - B-06 Server does not check that the creator is not already in another team of the same event; only the UI hides
     the button (`joiner.html:8`). A user can be in N teams of one event -> ambiguous team for scoring
     (`.first()` picks one). **Fix in rewrite** (one active team per user per event, enforced in DB).
   - B-05 No requirement to have joined the event (EventRole) to create/join teams. Board access still needs
     EventRole (R-17), so the effect is clutter, not access. **Fix in rewrite** (require join first) — confirm with PO.
   - B-07 Edit loads `Team.objects.get(id=team_id)` without checking `team.event == event_id`. **Fix**.
   - `created_by` / `updated_by` on create: `updated_by` not set on create (`events.py:111-115`). Trivial; fix.

### 3.3 Join team
1. Entry: `GET|POST /events/<event_id>/teams/<team_id>/join_team` -> `events.join_team` (`events.py:183-201`). UI:
   confirm modal "แจ้งเตือน !" / "ยืนยันการเข้าทีม" / "ยกเลิก" / "ตกลง" (`components/modals.html:1-22`), confirm is a
   plain link (GET).
2. Who: logged in; admin bypasses window.
3. Behavior:
   - R-13 Non-admin outside registration window -> flash, redirect joiner (`:188-191`).
   - R-14 If user already in **any** team of this event (any status) -> silently redirect joiner, no change (`:195-196`).
   - Else append user to `team.members`, save, redirect joiner.
4. Bugs:
   - B-08 Team not checked to belong to `event_id`, nor to be `active`; no member cap; GET (CSRF). **Fix in rewrite**.

### 3.4 Leave team
1. Entry: `GET|POST /events/<event_id>/teams/<team_id>/leave_team` -> `events.leave_team` (`events.py:165-180`). UI
   confirm "ยืนยันการออกจากทีม" (`components/modals.html:25-46`).
2. Who: logged in.
3. Behavior:
   - R-15 If user in members -> remove and save. If members list becomes empty -> `team.status="disactive"`
     (`:172-178`). Redirect joiner.
   - R-16 **No time-window check**: a player can leave during or after the competition. Their past transactions keep
     the old `team` ref, so they still count toward the old team (and the user row on the dashboard is keyed by
     (user, team) pair). If the last member leaves, the team becomes `disactive` and is **removed from all
     scoreboards** (dashboard filters `team_info.status == active`, `web/views/dashboards.py:130-134,159`).
4. Bugs: B-09 leaving mid-event wipes a team from the scoreboard / lets players hop teams after solving. GET/CSRF.
   **Fix in rewrite**: lock team membership after `started_date` (PO to confirm), POST only.

---

## 4. Challenge board (event play page)

1. Entry: `GET|POST /events/<event_id>/challenge` -> `events.challenge` (`events.py:204-236`), template
   `web/templates/challenges/index.html` (yes, under `challenges/`). Linked from events list, joiner, and navbar
   (`base/navbar.html:25-32`, shown on dashboard pages only while `started <= now <= ended`).
2. Who: logged in; must have joined (EventRole); team events need a team; admin bypasses all three checks.
3. Behavior (checks in this exact order):
   - R-17a Team event, non-admin, user in no team of this event -> flash "You must join a team to access this page",
     redirect joiner (`events.py:208-210`).
   - R-17b Non-admin and `started_date > now` -> flash "Event has not started yet", redirect `/events/` (`:212-214`).
   - R-17c Non-admin without any EventRole for the event -> redirect `/events/?msg=คุณกำลังพยายามเข้าไปใน
     กิจกรรมที่คุณไม่ได้เข้าร่วม` (`:223-225`).
   - R-18 **No end-time check**: board stays viewable after `ended_date` (submissions are blocked, R-24). No
     status/publish check either.
   - Header bar (`challenges/index.html:17-41`):
     - Team event: "Team Score", "Team Rank", "Individual Score", "Individual Rank". Solo: "Individual Score",
       "Individual Rank". Formulas in section 7.
     - "Countdown Timer:" counts down to `ended_date` (client-side, browser clock, parses naive server datetime as
       browser-local) showing `Xd Xh Xm Xs`; when negative shows "Out Of Time" with red flash (`:322-351`).
     - Link "Dashboard" -> `/dashboard/<id>`.
   - Body: one card per **category**, categories in order of first appearance among active EventChallenges
     (`Event.get_challenge_categories`, `models/events.py:51-73`). Inside, a table of active EventChallenges in that
     category (`get_event_challenges`, `:100-112`). Columns: icon, name + difficulty badge, "Point" =
     `success_score`, red drop = `first_blood_score`, eye = `hint_score`, skull = `fail_score`, "Solves", flag column
     (trophy if solved by me/my team, clock otherwise). Admin also sees "Transactions" link per row ->
     admin transaction log (section 9.5). Grid is 1 column for admin, 2 columns otherwise (`:56-57`).
   - R-19 "Solves" = number of transactions with status in {success, first_blood} for that EventChallenge in this event
     (`models/events.py:146-156`). Counts transactions, i.e. per solving user (solo) / per solving team (team, since
     the team is blocked after its first solve).
   - R-20 "Solved" flag = a success/first_blood transaction exists for (EventChallenge, **team**) in team events, or
     (EventChallenge, **user**) in solo events (`:158-173`).
   - Challenge modal ("Challenge Details") (`challenges/index.html:115-226`):
     - description (escaped text, not markdown), difficulty badge.
     - If `answer_type == "flag"`: "Example Submit: `<flag_prefix>{Answer}`" (`:125-129`). Plaintext: nothing.
     - If `challenge_url`: "Link URL: <url>".
     - "Files:" list of active ChallengeResources of the challenge, each linking to
       `/challenges/<resource_id>/download_file?event_id=<id>`, showing filename and size in KB with 2 decimals
       (`:138-159`).
     - Hint area: if hint already unlocked by me/my team -> hint text shown; elif not solved and challenge has a
       non-empty hint -> "Show hint" button (calls hint API, section 6); else nothing (`:162-195`).
     - If not solved: answer form (**GET** to submit endpoint) with input `answer` placeholder
       "Enter your answer..."; for flag-type, prefilled with `<flag_prefix>{}` (`:198-209`). If solved: green
       "Challenge Success" alert, no form (`:210-215`).
   - Result dialogs after submit, selected by `?dialog_state=` (`:7-15`, `components/dialog_state.html`):
     - `first_blood`: "First Blood" / "Congratulations! You are the first to solve this challenge!" / "OKAY" + fireworks.
     - `success`: "Success!" / "You have successfully completed the challenge!" / "OKAY" + fireworks.
     - `fail`: "Sorry :(" / "Something went wrong, please try again!" / "TRY AGAIN".
   - The page also calls `https://api.ipify.org` to display the client IP and shows a UTC+7 clock (`:242-252,354-363`).
4. Data read: events, event_challenges (active), challenges, categories, challenge_resources, transactions
   (aggregations), teams.
5. Bugs:
   - B-10 Disabled library challenges (`Challenge.status=disactive`) still appear if their EventChallenge is active.
     Port as-is unless PO says otherwise (Open questions).
   - B-11 Admin opening a **team** event board without being in a team crashes (500): `team_score()`/`team_rank()`
     do `team.id` on `None` (`models/events.py:213,299`). **Fix in rewrite**.
   - B-12 `team_score()`/`team_rank()` look up the user's team **without an event filter**
     (`models/events.py:193,296`) -> if the user is in teams of several events, header shows another event's team.
     **Fix in rewrite**.
   - Unused queries `teams`, `users`, `challenge_resources` (`events.py:216-218`). Do not port.

---

## 5. Flag submission (`submit_challenge`)

1. Entry: `GET|POST /events/<event_id>/challenges/<challenge_id>/submit_challenge?answer=<answer>` ->
   `events.submit_challenge` (`events.py:239-306`). Note `<challenge_id>` is an **EventChallenge** id.
2. Who: logged in. **No check of EventRole, team membership, event status, or that the EventChallenge belongs to
   the event** (B-13). Admin bypasses time checks.
3. Behavior, exact order:
   1. Load EventChallenge by id and Event by id; read `answer` from **query string** (`:242-247`).
   2. R-24 Non-admin: if `now < started_date` -> flash "Event has not started yet", redirect
      `/events/?msg=Event has not started yet` (`:250-252`); if `now > ended_date` -> flash "Event Time Out",
      redirect `/events/?msg=Event Time Out` (`:253-255`). So submissions are accepted for
      `started_date <= now <= ended_date` (inclusive).
   3. R-25 **First blood**: if **no** transaction with status in {success, first_blood} exists for this EventChallenge
      (any user/team) AND the answer is correct -> write Transaction(type=answer, status=**first_blood**,
      score=`first_blood_score`, answer, user, team (team events: the user's active team in this event, may be None))
      and redirect board with `dialog_state=first_blood` (`:245,257-270`).
      - First blood is decided by "no prior success row at the time of the check" (read-then-write, no lock).
      - The first solver gets **only** `first_blood_score`, not `first_blood_score + success_score` (Open question Q1).
   4. R-26 **Already solved -> no-op**: if the user's team (team event) or the user (solo) already has a
      success/first_blood transaction for this EventChallenge -> redirect board **without writing anything and
      without dialog** (`:278-284`, `models/events.py:421-439`). This is checked **before** correctness, so after a
      solve neither correct nor wrong resubmissions are recorded or penalized. In team events, once any member solves,
      all teammates are blocked.
   5. R-27 Wrong answer -> Transaction(type=answer, status=**fail**, score=`fail_score`, answer, user, team) and
      redirect `dialog_state=fail` (`:286-295`). **Every wrong attempt writes a row** (no rate limit, no cap).
   6. R-28 Correct answer (and someone else already solved) -> Transaction(type=answer, status=**success**,
      score=`success_score`, ...) and redirect `dialog_state=success` (`:297-306`).
   - R-29 Scores are **snapshotted** into `Transaction.score`; later edits of EventChallenge scores do not change past
     rows.
4. Answer check — `EventChallenge.check_answer` (`models/events.py:392-402`):
   - R-21 `answer_type == "flag"`: correct iff `answer == event.flag_prefix + "{" + challenge.answer + "}"`.
   - R-22 otherwise (plaintext): correct iff `answer == challenge.answer`.
   - R-23 Comparison is **exact Python string equality**: case-sensitive, whitespace-sensitive (no trim), no Unicode
     normalization, not constant-time. Missing `answer` param -> `None` -> always wrong -> recorded as fail with
     `answer=None` (save may fail validation because `answer` is required -> 500; unverified).
   - Admin preview checker (`web/views/api/challenges.py:35-52`) uses the same rule but with `hmac.compare_digest`
     and default prefix `flag`.
5. Data: reads event_challenges, events, challenges, teams, transactions; writes transactions.
6. Bugs / risks:
   - B-13 **Missing authorization**: any logged-in user can submit to any event (not joined, not in a team, event
     disactive/unpublished) and the EventChallenge need not belong to `event_id` -> a correct flag for EC of event B
     can be credited to event A (`transaction.event = event` from URL, `:263`). Disactive EventChallenges are still
     submittable. **Fix in rewrite**: require EventRole, team (team events), event active, EC active and
     `ec.event_id == event_id`.
   - B-14 **First-blood race**: two concurrent correct submissions can both see "no solve yet" and both get
     first_blood; also a user/team can get two solve rows (double score) by racing (check `:278` is not atomic).
     **Fix in rewrite**: unique partial index on (event_challenge, team-or-user) for solved rows + unique partial index
     "one first_blood per event_challenge", inside a transaction.
   - B-16 Submission over **GET** with the flag in the URL -> flags in access logs / browser history / Referer;
     CSRF: a malicious page can make a logged-in victim submit wrong answers and eat `fail_score` penalties.
     **Fix in rewrite** (POST + CSRF/SameSite).
   - B-17 No rate limit on attempts (brute force of short plaintext answers). **Fix in rewrite** (rate limit).
   - B-18 Team event + user without a team (or admin) -> transactions with `team=None`; `solve_challenge` then filters
     `team=None` which matches *other* teamless rows (`models/events.py:424-431`), so a teamless user may be told
     "solved". Fixed by B-13 fix.
   - B-19 Admin submissions are recorded and appear on scoreboards (dashboards do not exclude admins). Recommend
     **fix in rewrite** (admins use preview instead) — PO to confirm.
   - Plaintext answers stored in `challenges.answer` and every submitted answer (including correct flags) stored in
     `transactions.answer`, visible to admins. Port as-is (needed to verify flags); restrict to admins.
   - Unknown ids -> 500 (`.first()` None / `.get` DoesNotExist). Fix (404).

---

## 6. Hints

### 6.1 Unlock hint (`show_hint`)
1. Entry: `GET /api/events/<event_id>/event_challenges/<event_challenge_id>` -> `api.events.show_hint`
   (`web/views/api/event_challenge.py:13-54`); blueprint prefix `/api` (`web/views/api/__init__.py:3`). Called by the
   board's "Show hint" button via jQuery after a 1 s delay (`challenges/index.html:255-286`).
2. Who: logged in. No EventRole/team/end-time check.
3. Behavior:
   - 404 if event or EventChallenge not found (`:17-18,25-26`).
   - R-30 Non-admin and `started_date > now` -> 403 (`:20-22`). **No `ended_date` check**: hints can be unlocked (and
     penalty recorded) after the event ends.
   - R-31 Look for an existing hint transaction for this EventChallenge owned by the user's team (team event: active
     team in this event) or the user (solo) (`:28-36`). If found -> return `{"hint": challenge.hint}` with **no new
     charge** (`:38-39`).
   - R-32 Otherwise write Transaction(type=hint, status=hint, answer="", score=`hint_score`, event, event_challenge,
     user, team (team events)) and return `{"hint": challenge.hint}` (`:41-54`). Hint is charged **once per team**
     (team events) or **once per user** (solo). In team events the penalty row carries the unlocking member's `user`,
     so it lowers that member's *individual* score too.
   - R-33 Hint can be unlocked even after the challenge is solved via direct API call (UI hides the button when
     solved, `challenges/index.html:167`); penalty still applies.
   - Response hint is injected with `innerHTML` (`challenges/index.html:276`).
4. Bugs:
   - B-21 GET with side effect (penalty) -> CSRF can charge hint penalties. **Fix** (POST).
   - B-22 EC not checked to belong to event; no EventRole check. **Fix**.
   - B-23 Hint unlock when `challenge.hint` empty still charges and returns null. **Fix** (reject if no hint).
   - B-24 `innerHTML` with admin-authored hint (stored XSS by admins only). **Fix** (render as text).
   - Unlock is read-then-write -> concurrent clicks can charge twice. **Fix** (unique index (ec, owner) for hints).

### 6.2 Check hint (`check_hint`)
1. Entry: `GET /api/events/<event_id>/event_challenges/<event_challenge_id>/check` (`event_challenge.py:57-85`).
   Only used by JS `showQuestion()` which no template calls (`challenges/index.html:288-319`) -> effectively unused.
2. Behavior: returns `{"hint": <text>}` if a hint transaction exists, else `{"hint": null}`.
3. Bugs: B-25 **Info leak**: solo branch does not filter by user (`:78-80`) -> returns the hint for free if **anyone**
   unlocked it; team branch does not filter team by event (`:73`). **Fix in rewrite**: drop this endpoint; the board
   decides "hint unlocked" server-side (`EventChallenge.has_hint_unlocked`, `models/events.py:418-419`, which is
   correct: per team/user).

---

## 7. Scoring and rankings (the ledger)

All scores come from `transactions` for the event. **Legacy uses 4 different formulas** in different places; the
rewrite must pick one (Open question Q2). Exact legacy behavior:

- R-34 **Individual Score** (board header) `Event.competitor_score` (`models/events.py:265-291`): sum of `score` of
  **all** transactions with (event, user = me) — every fail and the hint rows I unlocked count.
- R-35 **Individual Rank** `competitor_rank` (`:228-263`): group all event transactions by user, sum score, then
  `$rank` by score desc (ties share a rank, next rank skips — "1,1,3"); the `partitionBy: "$user"` refers to a
  non-existent field so effectively one partition over all users (including admins and teamless rows). No time
  tiebreak. Returns 0 if user has no transactions.
- R-36 **Team Score** `team_score` (`:293-358`): for my team (B-12: first active team containing me, any event):
  - non-fail rows grouped by (event_challenge, status, type) taking **$max** score, summed: i.e. first_blood score +
    success score + hint score per challenge (one of each counted);
  - fail rows grouped by (event_challenge) taking **$min** score -> **each challenge's fail penalty counted at most
    once**, regardless of number of wrong attempts.
  - So the board's Team Score **differs** from the dashboard team score (R-38) whenever a team has >1 wrong attempt
    on a challenge.
- R-37 **Team Rank** `team_rank` (`:190-226`): group by team, sum score of all rows (fails all counted), `$rank` by
  score desc (ties share). Teamless rows form a `null` group that takes part in ranking.
- R-38 **Dashboard (logged-in) `/dashboard/<event_id>`** (`web/views/dashboards.py:29-272`):
  - Team event, team table: group by team, `total_score = sum(score)` of **all** rows, `last_success_date = max
    created_date of success/first_blood rows`; join teams; keep only `team.status == "active"`; sort by
    `total_score desc, last_success_date asc` (`:101-152`). Teams without any transaction are not listed.
  - Team event, individual table: group by (user, team), same sums; drop rows with no team or a non-active team
    (`:156-160`); sort same.
  - Solo event: group by user, same sums; drop users not `active` (`:247-250`); sort `total_score desc,
    last_success_date asc`.
  - Tiebreak meaning: equal score -> whoever reached their **last solve earlier** ranks higher. Note Mongo sorts
    `null` first in ascending order, so a tied competitor with **no** solve ranks above one with solves (B-26).
  - Rank number = row position (1,2,3 — no shared ranks). Team table shows 🥇🥈🥉 for rows 1–3.
- R-39 **Public dashboard `/dashboard/<event_id>/publish_dashboard`** (`dashboards.py:276-503`): same as R-38 except:
  - team-mode individual pipeline has the `$cond` **inverted** (`:300-306`): `last_success_date` = latest
    **non-solve** row -> wrong tiebreak (B-27);
  - solo mode has **no** `last_success_date` tiebreak (`:445-474`) (B-27).
- Score sign conventions: solves positive, hint and fail scores are ≤ 0 by model constraint (stored as negatives).
  Totals can go negative.
- Admin deleting a transaction (9.6) changes all formulas immediately; deleting a first_blood row does **not** promote
  the next solver.
- Soft-deleted EventChallenges' transactions still count in every formula (no EC status filter in aggregates).

Bugs:
- B-26/B-27 inconsistent formulas and tiebreaks across board header, dashboard and public dashboard.
  **Fix in rewrite**: one scoring function used everywhere (recommend: sum of all ledger rows of active ECs, tiebreak
  = earliest time the final score was reached / last solve, nulls last). PO to confirm fail-penalty semantics.

---

## 8. Dashboards / scoreboard pages

### 8.1 Logged-in dashboard
1. Entry: `GET|POST /dashboard/<event_id>` -> `dashboards.index` (`web/views/dashboards.py:29-272`), template
   `dashboards/index.html` (admin layout if admin, else user layout, `:1-3`).
2. Who: **any logged-in user, for any event id** (no EventRole / publish check) (B-28).
3. Behavior: title "`<event name>` Event Leaderboard".
   - Team event: two cards. "Team Rank" ("Updated every 1 minute"): columns Ranking (🥇🥈🥉 then number),
     Organization (distinct org logos of members, tooltip org name), Team (logo), "Name & Organization" (team name +
     org names joined by " / "), Score (0 if falsy). "Individual Rank" with "Countdown timer:": Ranking, Organization
     logo or "No Org", Name (`display_name`), Team logo or "No Team", team name or "No Team or Organization", Score.
   - Solo: one card "Individual Rank (Updated every 1 minute)" with countdown: Ranking, Avatar, Name
     (`display_name`), Organization logo + name or "No Organization", Score.
   - R-40 Page **auto-reloads every 60 s** (`dashboards/index.html:277-279`); countdown to `ended_date`, "Out Of Time"
     when passed.
   - Names shown are `display_name` only (default `""` in `models/users.py:20`) -> blank names possible (B-29).
   - Team logo default `static/images/hacker.png` (`models/teams.py:30-38`). Team logo served by
     `GET /teams/<team_id>/picture/<filename>` (public, `web/views/teams.py:188-199`).
4. N+1 queries per row (`dashboards.py:156-185`). Fix in rewrite (single query).

### 8.2 Public dashboard (projector view)
1. Entry: `GET|POST /dashboard/<event_id>/publish_dashboard` (`dashboards.py:276-503`), template
   `dashboards/publish_dashboard.html` (standalone page, Tailwind/daisyUI CDN), same layout as 8.1, auto reload 60 s
   (`publish_dashboard.html:241-242`).
2. Who: **anyone, no login**, for **any** event id, including disactive/unpublished (B-28).
3. Formulas: R-39.

### 8.3 Brython "MainMonitor"
`web/static/brython/monitors/main.py:10-26` is an empty polling skeleton (60 s interval, `setup()` is `pass`) and is
**not referenced by any template** (grep shows no use). Nothing to port; the "monitor" behavior that exists is the
60 s full-page reload in 8.1/8.2. Rewrite may replace with polling/SSE.

Bugs: B-28 scoreboards visible for any event id (logged-in) / any event id incl. hidden events (public).
**Fix in rewrite**: public dashboard only for active + published events (or an explicit "public scoreboard" flag);
logged-in dashboard require joined or admin. PO to confirm.

---

## 9. Admin side

All admin routes are under blueprint `admin` (`/admin`, `web/views/admin/__init__.py:5`) -> sub-blueprint
`events` (`/admin/events`, `web/views/admin/events.py:24`) and `teams` (`/admin/teams`). There is **no blueprint-level
guard**; each view has its own decorator.

### 9.1 Event list
1. `GET|POST /admin/events/` -> `admin.events.index` (`admin/events.py:27-57`), template `admin/events/index.html`.
2. Admin only.
3. Filters (GET `SearchEventForm`, `forms/events.py:136-139`): `name` (case-insensitive contains), `type`
   (""=All/solo/team), `status` (""=All/active/disactive). Order `-created_date`, 12 per page. Card shows dates,
   status, buttons "Edit Event", "Event Challenges", "Dashboard"; header link to public dashboard list.

### 9.2 Create / edit event
1. `GET|POST /admin/events/create`, `/admin/events/<event_id>/edit` -> `admin.events.create_or_edit`
   (`admin/events.py:254-300`); form `EventForm` (`forms/events.py:8-64`); template `admin/events/create_or_edit.html`.
2. Admin only.
3. Fields: Code, Name, Description (textarea), Flag Prefix (rendered as textarea), six datetimes in format
   `%Y-%m-%dT%H:%M` (all `Optional()` in the form but required in the model), type ("เลือกประเภท": solo/team), status.
   - R-41 Create-page defaults (`:263-285`): publish start = today 00:00, publish end = today 00:00 + 7 days,
     register start = now (minute precision), register end = now + 30 min, started = today 00:00,
     ended = today 00:00 + 1 day.
   - Save: populate all fields, set created_by on create, updated_date/updated_by always; redirect admin events list.
   - R-42 `code` must be unique (DB unique index -> duplicate raises NotUniqueError -> 500 in legacy).
4. Bugs:
   - B-30 **The create defaults are assigned on POST too** (the block is not guarded by `request.method == "GET"`),
     overwriting the dates the admin typed -> a newly created event always gets the default dates; admin must edit
     afterwards. **Fix in rewrite**. (High confidence from reading `:258-292`; verify on staging if possible.)
   - B-20 No validation that publish/register/start/end are ordered or that register ends before start. **Fix**
     (validate start < end for each pair; PO to decide whether register may overlap competition).
   - Empty optional date -> `None` into required model field -> save error 500. Fix (required).
   - No event delete; deactivation via status only. Port as-is.

### 9.3 Event challenges (attach challenges + scores)
- List: `GET|POST /admin/events/<event_id>/challenge` -> `admin.events.challenge` (`admin/events.py:109-136`),
  template `admin/events/challenge.html`. Admin only. Cards per category (order of first appearance), rows show
  name, badge, Point=success, first blood, hint, fail, actions: Preview, Edit, Delete (confirm modal "Delete
  Challenge" / "Are you sure you want to delete <name>?"), Transactions. Buttons "Add Score Challenge",
  "Add Multiple Challenge", "Manage User Role".
  - Preview modal (`challenge.html:97-227`): shows challenge as players see it; "Show hint" reveals locally (no
    transaction); answer checked by `GET /api/challenge/<challenge_id>/check?answer=&flag_prefix=<event prefix>`
    (`web/views/api/challenges.py:35-52`, admin only, constant-time compare) -> "Correct Answer" / "Wrong Answer" /
    "Cannot check answer right now". **No transaction written.** Port as-is.
- Add/edit one: `GET|POST /admin/events/<event_id>/create` and `/admin/events/<event_id>/challenges/<ec_id>/edit` ->
  `admin.events.create_or_edit_challenge` (`admin/events.py:139-182`), form `EventChallengeForm`
  (`forms/events.py:67-88`): "First Blood Score", "Score" (success), "Hint Score", "Failure Score", "Challenge"
  (select of **all** challenges, any status). Saves EC with event, challenge, created_by and updated_by = current user
  (created_by is overwritten on edit).
  - B-31 **MISSING AUTH: this view has no `roles_required`/`login_required`** (`admin/events.py:139-147`). Any
    logged-in user can create EventChallenges or change scores of existing ones (e.g. set their solved challenge to
    10000 for future solvers or attach challenges), and anonymous users can at least view the form listing all
    challenge names. **Fix in rewrite** (admin only). Critical.
  - B-32 No duplicate check: same challenge can be attached twice (the multi-add excludes already-attached ones, the
    single add does not). **Fix** (unique (event, challenge) among active).
  - B-33 Score sign constraints (first_blood/success ≥ 0, hint/fail ≤ 0) are only model-level; violations likely
    raise ValidationError -> 500 (flask-mongoengine skips NumberRange when bound is 0; unverified). **Fix**: form
    validation with messages.
- Add multiple: `GET|POST /admin/events/<event_id>/add_multiple_challenges` (`admin/events.py:193-251`), template
  `admin/events/add_multiple_challenges.html` (confirm button "ยืนยัน"). Admin only.
  - Lists `status=active` challenges **not already attached (active ECs)** as "`<name> - [<category>]`", with search
    by name/category client side; per selected challenge four required number inputs
    `first_blood_score_<id>`, `success_score_<id>`, `hint_score_<id>`, `fail_score_<id>`; hidden `challenge_order`
    JSON array defines insert order.
  - R-43 For each id in `challenge_order` create an active EventChallenge; non-integer score -> 0
    (`get_int_from_form`, `:185-190`).
- Delete: `GET|POST /admin/events/<event_challenge_id>/delete` (`admin/events.py:303-311`). Admin only. R-44 Soft
  delete (`status="disactive"`). Transactions kept and still counted in scores (Open question Q6). GET -> CSRF. Fix
  to POST.

### 9.4 Event roles
- List: `GET|POST /admin/events/<event_id>/event_roles` (`admin/events.py:99-106`), template `event_roles.html`:
  two sections, contributors and competitors (full name + role + edit link). Admin only.
- Create/edit: `GET|POST /admin/events/<event_id>/event_roles/create`, `.../event_roles/<event_role_id>/edit`
  (`admin/events.py:60-96`), form `EventRoleForm` (`forms/events.py:91-109`): User (select of **all** users, full
  name), Role (`competitor`/`contributor`). Saves role with event, user, created_by (create only), updated_*.
  Admin only.
  - R-45 Admin can add a user to an event without the code and outside the registration window.
  - R-46 What each role may do: **no code path distinguishes `competitor` from `contributor`** except the admin list
    grouping and the solo-event user filter in transaction log (`admin/events.py:327-333` lists only competitors).
    Both can play, submit, score and appear on scoreboards. `EventRole.status` is never read or editable.
  - No delete/revoke of an event role exists. B-34 duplicates possible. **Fix** (unique, add revoke).

### 9.5 Transaction log per event challenge
- `GET|POST /admin/events/<event_id>/event_challenges/<ec_id>/view_transactions` (`admin/events.py:314-370`),
  template `view_transactions.html`. Admin only.
- Filters (query string): team (team events: active teams of event, "ทั้งหมด" = all), user (solo events: users with
  competitor role, "ทั้งหมด"), status ("ไม่มี" = none / First blood / Success / Fail / Hint). Order `-created_date`,
  8 per page.
- Each row: user full name, "Team: <name>" badge, "Time:" `%Y-%m-%d %H:%M:%S`, "Answer:" raw submitted answer,
  "Score:", status pill (Hint / FirstBlood / Success / Fail), delete button.
- Filter by event_challenge only (not by event) — fine since EC belongs to one event.

### 9.6 Delete transaction
- `GET|POST /admin/events/<event_id>/transactions/<transaction_id>/delete` (`admin/events.py:373-390`). Admin only.
  Confirm modal "Delete Transaction" / "Are you sure you want to delete this transaction by <name> (Team: <team>)?".
- R-47 **Hard delete**; redirects back to the EC's log; missing id -> admin events list. Used to remove penalties
  or revoke solves. Deleting a solve row makes the challenge unsolved for that user/team again (they can resubmit).
  No audit trail (B-35, **fix in rewrite**: keep audit/soft delete). GET -> CSRF (fix).

### 9.7 Teams management (admin)
- `GET|POST /admin/teams/` (`admin/teams.py:22-26`): all `active` teams (all events + legacy non-event teams).
- Create/edit `GET|POST /admin/teams/create`, `/admin/teams/<team_id>/edit` (`admin/teams.py:29-100`): name,
  members (multi-select of active users **that have an organization**), picture.
  - R-48 Edit cannot remove the team creator: error "Don't remove header in team" (`:86-96`).
  - B-36 Admin form has **no event field** -> admin-created teams have `event=None` and are unusable in events.
    Picture upload references `form.picture` which does not exist on the form (`:66-80`) -> crash when a picture is
    uploaded. No one-team-per-event check when adding members. **Fix in rewrite** (team must belong to an event).
- Delete `GET|POST /admin/teams/<team_id>/delete` (admin): soft delete (`disactive`) -> team disappears from scoreboards.
- Recover `GET|POST /admin/teams/<team_id>/recover` (`admin/teams.py:114-120`): B-37 **only `login_required`**, any
  user can reactivate any team. **Fix**.
- Picture `GET /admin/teams/<team_id>/picture` (admin).

### 9.8 Legacy global teams page (player) — security note
`/teams/*` (`web/views/teams.py`) manages non-event teams (requires organization, max 3 members, "You have already
created a team."). Not part of the event flow, but: B-38 `/teams/<team_id>/delete` and `/teams/<team_id>/recover`
are `login_required` only with **no ownership check** (`web/views/teams.py:168-185`) -> any logged-in user can
deactivate any event team, removing it from the scoreboard. **Fix in rewrite** (do not port this page; if ported,
owner/admin only). Also B-39 `/challenges/create` and `/challenges/<id>/edit` (`web/views/challenges.py:53-95`) are
`login_required` only -> any player can edit a challenge's **answer**. Out of this spec's scope but critical for CTF
integrity — **fix in rewrite** (admin only).

### 9.9 Challenge file downloads (player)
`GET|POST /challenges/<challenge_resource_id>/download_file?event_id=` (`web/views/challenges.py:98-144`), logged in.
- R-49 Admin: always. Others: allowed iff there exists an **active** EventChallenge for the resource's challenge whose
  event is `active`, has `started_date <= now`, matches `event_id` if given, and (team event) user is in a team of
  that event (any team status) / (solo) user has an EventRole. Else 403. 404 for bad id.
- No `ended_date` check: files remain downloadable after the event (port as-is; PO may decide).

---

## 10. Thai UI copy worth keeping
- `คุณกำลังพยายามเข้าไปใน กิจกรรมที่คุณไม่ได้เข้าร่วม` — "You are trying to enter an event you have not joined"
  (`web/views/events.py:224`).
- Join-team modal: `แจ้งเตือน !` (Alert!), `ยืนยันการเข้าทีม` (Confirm joining the team), `ยกเลิก` (Cancel), `ตกลง` (OK)
  (`web/templates/components/modals.html:5-17`).
- Leave-team modal: `ยืนยันการออกจากทีม` (Confirm leaving the team) (`components/modals.html:32`).
- Event type label `เลือกประเภท` (Select type) (`web/forms/events.py:22`).
- Multi-add confirm button `ยืนยัน` (Confirm) (`admin/events/add_multiple_challenges.html:64`).
- Filter options `ทั้งหมด` (All), `ไม่มี` (None) (`web/views/admin/events.py:324,331,335`).
- Model comment for penalties: `ใส่ค่าติดลบไปเลย` (enter negative values directly) (`models/events.py:383-384`) —
  use as admin form helper text.
Everything else in the player UI is English (e.g. "Choose a CTF Events", "Joined Events", "Available Events",
"Enter Code", "Join", "Waiting the Competition.", "Create Team", "Go To Challenge", "Waiting to Challenge...",
"Join Team", "Leave Team", "Edit Team", "Challenge Details", "Example Submit:", "Show hint", "Enter your answer...",
"Challenge Success", "First Blood", "Out Of Time", "Updated every 1 minute"). Flash messages listed in sections 2–5.

---

## 11. Rules summary (for implementers)
R-01..R-49 above. Count: 49 rules (some with sub-rules R-17a–c). Key ones:
- Time windows (all inclusive, server local time): publish (list visibility), register (join, team create/join/edit,
  lobby), competition (submit). Board only checks start (R-17b, R-18); hints only check start (R-30); downloads only
  check start (R-49).
- First blood = first correct submission while no success/first_blood row exists for that EventChallenge (R-25);
  first solver gets `first_blood_score` instead of `success_score`.
- Repeat correct and any wrong submissions after a solve: ignored, no row (R-26). Team-wide in team events.
- Flags: `prefix + "{" + answer + "}"`, exact and case-sensitive (R-21..R-23).
- Hint: charged once per team/user, `hint_score` snapshot (R-31, R-32).
- Fail: every wrong attempt before solving writes a `fail_score` row (R-27).

---

## 12. Acceptance tests

Setup unless stated: event E (`code="COE2026"`, `flag_prefix="CoE"`, active, publish/register/competition windows
containing *now*), challenge C (`answer="h3llo"`, `answer_type=flag`, hint "look at headers"), EventChallenge EC (E, C,
first_blood=150, success=100, hint=-20, fail=-5). Users P1, P2 (players), A (admin).

Listing / joining
- T-01 Given E is active and inside publish window and P1 not joined, When P1 opens the events page, Then E is under
  "Available Events" with a code field and Join button.
- T-02 Given now < publish_started_date, When P1 opens events, Then E is not shown; When A opens events API/list,
  Then E is included (admin sees all).
- T-03 Given registration open, When P1 joins with code "COE2026", Then one EventRole(E,P1,competitor) exists and E
  moves to "Joined Events".
- T-04 Given registration open, When P1 joins with "coe2026", Then no EventRole is created and an error
  "Code mismatch" is shown (rewrite must show it).
- T-05 Given now > register_ended_date, When P1 joins with the right code, Then it is rejected with
  "Registration is not active for this event"; When A does the same, Then it succeeds.
- T-06 Given P1 already joined, When P1 joins again, Then still exactly one EventRole (fix B-01).
- T-07 Given now == register_ended_date exactly, When P1 joins, Then it succeeds (inclusive bound).

Teams
- T-08 Given team event E, P1 joined and in no team, When P1 creates team "Alpha", Then Team(Alpha, event=E,
  members=[P1], active) exists.
- T-09 Given P1 is in Alpha of E, When P1 tries to create another team in E, Then it is rejected (fix B-06).
- T-10 Given P2 in no team of E, When P2 joins Alpha during registration, Then members=[P1,P2]; When P2 tries to join
  team Beta of E, Then nothing changes.
- T-11 Given P2 is not a member of Alpha, When P2 edits Alpha, Then "You are not a member of this team".
- T-12 Given Alpha has only P1, When P1 leaves, Then Alpha.status = disactive and Alpha is absent from scoreboards.
- T-13 Given a team event and P1 joined but in no team, When P1 opens the board, Then redirected to the lobby with
  "You must join a team to access this page".

Board access
- T-14 Given now < started_date, When P1 (joined) opens the board, Then redirected with "Event has not started yet";
  When A opens it, Then it renders.
- T-15 Given P2 has no EventRole for solo event E, When P2 opens the board, Then redirected with
  "คุณกำลังพยายามเข้าไปใน กิจกรรมที่คุณไม่ได้เข้าร่วม".
- T-16 Given now > ended_date, When P1 opens the board, Then it renders (read-only) and countdown shows "Out Of Time".
- T-17 Given EC is soft-deleted, When P1 opens the board, Then EC is not listed.

Submissions (solo E)
- T-18 Given no one solved EC, When P1 submits "CoE{h3llo}", Then a Transaction(first_blood, score=150) is written
  and the First Blood dialog shows.
- T-19 Given P1 has first blood, When P2 submits "CoE{h3llo}", Then Transaction(success, 100) and Success dialog.
- T-20 Given P2 solved EC, When P2 submits "CoE{h3llo}" again or "wrong", Then no transaction is written and no
  penalty applies.
- T-21 When P1 submits "coe{h3llo}", "CoE{H3llo}", " CoE{h3llo}" or "CoE{h3llo} ", Then each is a fail
  (case/whitespace sensitive) with score -5.
- T-22 Given plaintext challenge with answer "42", When P1 submits "42", Then correct; When P1 submits "CoE{42}",
  Then fail.
- T-23 Given P1 submitted 3 wrong answers then the correct one, Then the ledger has 3 fail rows (-5 each) and one
  solve row; P1's Individual Score = sum of all 4 rows.
- T-24 Given now > ended_date, When P1 submits, Then rejected with "Event Time Out" and no row is written; given now
  < started_date, Then "Event has not started yet".
- T-25 Given P3 has no EventRole for E, When P3 submits a correct flag, Then it is rejected (fix B-13).
- T-26 Given EC belongs to event F, When P1 submits to `/events/E/.../EC`, Then rejected (fix B-13).
- T-27 Given 2 users submit the correct flag concurrently with no prior solve, Then exactly one first_blood row
  exists and the other gets success (fix B-14).
- T-28 Given admin changes EC.success_score to 200 after P2 solved, Then P2's stored score stays 100.

Submissions (team E)
- T-29 Given Alpha = [P1,P2], When P1 solves EC, Then the row has team=Alpha, user=P1; EC shows solved for P2 too;
  When P2 then submits anything for EC, Then no row is written.
- T-30 Given Alpha solved EC first, When Beta solves EC, Then Beta gets success (100), not first blood.

Hints
- T-31 Given P1 has not unlocked EC hint, When P1 clicks Show hint, Then a Transaction(type=hint, status=hint,
  score=-20, answer="") is written and the hint is returned.
- T-32 Given P1 already unlocked, When P1 requests again, Then the hint is returned and no new row is written.
- T-33 Given team event and P1 unlocked for Alpha, When P2 (Alpha) opens EC, Then the hint is displayed without
  charge; the penalty row has user=P1.
- T-34 Given now < started_date, When P1 requests the hint, Then 403 and no row.
- T-35 Given P1 unlocked a hint in solo E, When P2 opens EC, Then P2 does not see the hint (fix B-25).

Scoreboard
- T-36 Given solo E with P1 = 150 (last solve 10:00) and P2 = 150 (last solve 09:00), When the dashboard loads,
  Then P2 ranks 1 and P1 ranks 2.
- T-37 Given team event, team Alpha disactive, Then Alpha and its members do not appear on the dashboard.
- T-38 Given the dashboard is open, Then it refreshes data at least every 60 s.
- T-39 Given an event with publish window in the past or status disactive, When an anonymous user opens its public
  dashboard, Then 404 (fix B-28, pending PO).
- T-40 The board header Individual/Team score equals the dashboard score for the same user/team (fix B-26).

Admin
- T-41 Given a non-admin logged-in user, When they POST to create/edit an EventChallenge, Then 403 (fix B-31).
- T-42 Given A creates an event and enters custom dates, Then the saved event has exactly those dates (fix B-30).
- T-43 Given A opens "create event", Then defaults are: publish today 00:00 to +7 days, register now to now+30 min,
  competition today 00:00 to tomorrow 00:00.
- T-44 Given A sets started_date >= ended_date, Then validation error (fix B-20).
- T-45 Given A sets hint_score = 5 or first_blood_score = -1, Then a form validation error (not 500).
- T-46 Given challenge C already attached to E, When A opens "Add Multiple Challenge", Then C is not offered; When A
  tries to attach C again via single add, Then rejected (fix B-32).
- T-47 Given A soft-deletes EC, Then players no longer see it and cannot submit to it.
- T-48 Given A deletes P1's first_blood row, Then P1's score drops by 150 and P1 can submit EC again; no other row
  is promoted to first blood.
- T-49 Given A adds P2 as `contributor` of E, Then P2 can open the board and submit (legacy parity; see Q4).
- T-50 Given A filters the EC transaction log by status=fail, Then only fail rows for that EC are listed, newest
  first, 8 per page, with raw answers visible.
- T-51 Given A previews C with "CoE{h3llo}", Then "Correct Answer" and no transaction is written.
- T-52 Given P1 (non-admin, logged in), When P1 calls team delete/recover or challenge edit endpoints for a team/
  challenge they do not own, Then 403 (fix B-37, B-38, B-39).
- T-53 Given a solo event P1 joined and started, When P1 downloads a file of EC, Then 200; given P2 not joined,
  Then 403; given now < started_date, Then 403.

Count: 53 acceptance tests.

---

## 13. Top bugs / security holes (prioritized)
1. B-31 Admin EventChallenge create/edit has no auth — any user can change scores/attach challenges.
2. B-39 / B-38 / B-37 Player-reachable challenge edit (answers), team delete/recover with no ownership checks.
3. B-13 Submit endpoint lacks join/team/event-ownership checks; cross-event credit possible.
4. B-14 First-blood and double-solve races (read-then-write).
5. B-16 / B-21 / B-03 State-changing GETs (submit, hint, join, leave, delete) -> CSRF and flags in URLs/logs.
6. B-30 Event creation overwrites admin-entered dates with defaults.
7. B-26/B-27 Four inconsistent score/tiebreak formulas (board vs dashboard vs public dashboard).
8. B-25 `check_hint` leaks hints unlocked by others (solo).
9. B-28 Scoreboards of hidden events readable (public endpoint takes any id).
10. B-11/B-12 Team header crashes for teamless admins / shows wrong event's team.

---

## Open questions (for the product owner)
- **Q1 First blood value**: first solver gets only `first_blood_score` (legacy). Is it meant as the total for the
  first solver, or a **bonus on top of** `success_score`? (Board labels "Point" = success_score and a separate drop
  icon = first blood.)
- **Q2 Fail penalty**: every wrong attempt is a ledger row, but the board's Team Score counts the fail penalty only
  once per challenge while the dashboard counts every attempt. Which is intended — per attempt, once per challenge,
  or capped? Also: should fail penalties stop after the challenge is solved (legacy: yes, implicitly)?
- **Q3 Scoreboard tiebreak**: legacy logged-in dashboard = earlier last solve wins; public dashboard is broken/no
  tiebreak; header ranks share ties. Confirm "equal score -> earlier time of reaching that score/last solve wins".
- **Q4 Event roles**: `contributor` has no special behavior (plays and scores like a competitor). What should a
  contributor be able to do (author challenges for the event? view transactions? be hidden from scoreboard?), or
  drop it?
- **Q5 Team rules**: max team size for event teams (legacy event teams: unlimited; global teams page: 3)? Lock team
  membership after competition start? Who may edit/kick (creator vs any member)? Must users join the event (code)
  before creating/joining a team?
- **Q6 Deleted/disabled content**: should transactions of soft-deleted EventChallenges keep counting? Should
  disabled library challenges be hidden from running events?
- **Q7 Admin play**: should admin submissions/hints be recorded and shown on scoreboards (legacy: yes)?
- **Q8 Post-event**: board, files and hint API stay available after `ended_date` (hints still charge). Keep the board
  read-only after end? Block hint unlock after end?
- **Q9 Publish vs joined**: joined players lose the event from their list after `publish_ended_date`. Intended?
- **Q10 Public scoreboard**: which events may be shown without login (any active+published? a per-event flag?),
  and should logged-in non-participants see dashboards?
- **Q11 Flag matching**: keep exact case-sensitive match, or trim whitespace / case-insensitive prefix? Support
  multiple accepted answers or regex? (legacy: single exact string).
- **Q12 Rate limiting**: acceptable attempts per minute per user/team?
- **Q13 `EventCompetitor`** collection is never written; drop it?
- **Q14 Display names**: dashboards show `display_name`, which defaults to empty. Fall back to full name/username?
- **Q15 Timezone**: legacy uses naive server-local (Bangkok) time; rewrite should store UTC (timestamptz) and render
  Asia/Bangkok — confirm.
