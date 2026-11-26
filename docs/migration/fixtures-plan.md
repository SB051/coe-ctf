# Synthetic Mongo fixtures plan

Goal: a reproducible Mongo 7 dataset shaped like production (as far as the code tells us), including dirty data, so the migration script and its verification can be built and tested before anyone has prod access.

## How to generate
- **Generator: Python + pymongo + gridfs + bson**, *not* mongoengine.
  - Using the legacy mongoengine models would apply validation and defaults, and so could never produce the dirty cases. Raw pymongo writes exactly the on-disk shapes: `DBRef` for `dbref=True`, plain `ObjectId` for `transactions.*`, `Binary` passwords.
  - Use mongoengine only for a **"clean baseline" subset**: build docs with the real models from `noppakao/models` and call `.to_mongo()` without saving. Diffing that output against the generator output proves the generator's "clean" shapes match what the app writes.
- Seeded RNG (`random.Random(SEED)`), so the same seed gives the same ObjectIds (`ObjectId(struct.pack(">I", ts) + rng.randbytes(8))`) and the same files. ObjectId timestamps sit within a realistic span (2023-01 .. 2026-10) and are **consistent with `created_date` + 7h skew**, to test the timezone rule (plus a few without skew to test the detector).
- Sizes: `--scale small` (~50 users, for unit tests in CI) and `--scale large` (~5k users, ~200k transactions, ~2 GB GridFS optional), for timing.
- Output: run against a disposable `mongo:7` container, then `mongodump --archive --gzip`. Commit only the **small** archive (or the generator plus its seed) to the repo, under `fixtures/legacy-mongo/` in coe-ctf (owner of that path: whoever builds the migration).
- Passwords: generate with **Python `bcrypt`** at `$2b$12$` the way Flask-Bcrypt does, with `werkzeug.security.generate_password_hash` for pbkdf2/scrypt. Keep a sidecar `fixtures/passwords.json` (`username -> plaintext`) so the TS verifier can prove that `Bun.password.verify` accepts Python-made hashes.
- Each dirty case gets a **tag** in an extra collection `_fixture_manifest {collection, _id, case}`. The migration test asserts that every tagged doc ends up where `mapping.md` says (row / null FK / quarantine with reason Dn).
- Expected-results file: the generator also writes `expected.json` (per-event totals, per-user and per-team scores using the legacy formulas, row counts, quarantine counts). The test diffs it against the migration's verification output.

## Realistic shape (clean data)
- organizations 3-10. users N, of whom ~70% bcrypt, ~15% OAuth-only (`b""`) with `resources`, ~5% werkzeug hashes, plus admin.
- categories ~8 (web, pwn, crypto, forensics, reverse, misc, osint, Thai names). challenges ~150, 0-3 resources each.
- events ~10: solo and team, past, current and future. 10-40 event_challenges each, scores like 500/300/-50/-10.
- teams 2-5 members. event_roles for every participant. event_competitors per team registration.
- transactions: per participant per challenge, 0-5 fails, optionally 1 hint, optionally a success. The first solver gets first_blood.
- courses 5 with course_type, 10-40 contents (header/section/question with `exp_`), enrollments, transaction_course spanning streaks.
- configs: one `level_config` with string keys.
- GridFS: avatars (small PNG/JPEG), team pictures, challenge resources (zip, pcap, ELF; a few >16 MB for multipart in large scale), media in the `media` bucket.

## Edge cases the fixture MUST contain
### References
- [ ] DBRef refs on all `dbref=True` fields. **Plain ObjectId** on `transactions.event/event_challenge/team/user`.
- [ ] A few `dbref=True` fields stored as plain ObjectId (simulating older code) *(assumption)*.
- [ ] Dangling optional ref: `users.organization`, `challenges.category`, `course.cover_image`, `media.owner`, `teams.event`.
- [ ] Dangling required ref: `transactions.event_challenge` (deleted), `transactions.user` (deleted user), `enroll_course.course`, `event_roles.user`.
- [ ] `teams.members` with duplicates, a dangling user, and an empty array.
- [ ] `users.enrolled_course` list with courses that do and do not have an `enroll_course` row.
- [ ] Category / team with `created_by` missing (the `require=True` typo).

### Users / auth
- [ ] `$2b$12$` bcrypt. `$2a$` bcrypt. Werkzeug `pbkdf2:sha256:600000$..` and `scrypt:32768:8:1$..`. Password stored as **str** instead of Binary. `b""`. Field missing. Garbage bytes.
- [ ] A password over 72 bytes (bcrypt truncation). A Thai/emoji password.
- [ ] Emails differing only by case (`A@x.com` / `a@x.com`). One `""` email. One email with surrounding spaces.
- [ ] Username equal to an email longer than 64 chars. A username with spaces (LINE style).
- [ ] roles: `["user","user","staff"]`, `[["admin"]]` (nested, from `roles=[roles]`), `[]`, unknown role `"superuser"`.
- [ ] status: active, disactive, unregistered, missing, unknown `"banned"`.
- [ ] first_name/last_name `None`/missing (OAuth). `display_name` empty.
- [ ] `resources` with google (`sub`), facebook (`id`), line (`sub`), psu (`username`), engpsu. One user with two providers.
- [ ] Both an avatar and a picture_url, avatar only, picture_url only, and an avatar pointing to a missing `fs.files`.
- [ ] Undeclared field `subid` on one user.

### Organizations (duplicate class)
- [ ] organizations.py-shaped doc (image, status, last_updated_by). users.py-shaped doc (`logo`, `provice`). A doc with both `image` and `logo`. A name shorter than 4 chars.

### Events / scoring
- [ ] Duplicate `first_blood` on the same event_challenge (race). Sorted by created_date the "wrong" one comes first, but sorted by `_id` the order is reversed.
- [ ] Positive `hint_score`/`fail_score` and negative `success_score` (the ignored `min=`/`max=`).
- [ ] Team-event transaction with `team: null`. Solo-event transaction carrying a team.
- [ ] Duplicate hint transactions for the same owner.
- [ ] A user in two active teams of the same event.
- [ ] An event missing `status`. An event with a legacy `publish_date` and no `publish_started_date`. An event with `ended_date < started_date`. A duplicate `code` in different case.
- [ ] `event_challenges`/`event_roles` dates at midnight (DateField). The same (event, challenge) pair twice.
- [ ] Duplicate `event_roles` (event, user) with different status.
- [ ] `event_competitors` repeated for the same team, and one with `team` null but a `team_name`.

### Courses
- [ ] `course.name` missing. `course_type` dangling.
- [ ] course_content with `index` null and with duplicate indexes. Type question with `course_question` null. `exp_` null.
- [ ] transaction_course with `result` missing, `"failed"`, and duplicates on the same day (streak/EXP double count). Spanning a midnight in the +07 skew (streak correctness after TZ conversion).
- [ ] Duplicate enroll_course (user, course).

### Files
- [ ] Orphan `fs.files` (not referenced). A `fs.files` with missing chunks. A zero-length file. Missing `contentType`. Unicode/Thai filenames, names with `/` and `..`.
- [ ] `media` with `is_encrypted: true` (random bytes). `ticket`/`breach` set to random ObjectIds. `status: "trash"`.
- [ ] A challenge doc with legacy undeclared `challenge_file` (GridFS id), `problem_solvers`, `uploaded_date`.
- [ ] `challenge.description` / `course_content.content` with embedded `/media/<id>/download/<name>` and `/courses/<id>/image/...` URLs.

### Misc
- [ ] `configs.level_exp_table` with string keys. A second config doc. A non-numeric value.
- [ ] `oauth2_tokens` with a 1970 `expires`, several per user per provider, `user` null.
- [ ] An unknown extra collection (`upload_data`, `organization_user_roles`), so the script reports collections it does not handle.
- [ ] Enum typo values: `status: "deactive"`, `hard_level: "Hard"`, `answer_type: "text"`.

## Tests that use the fixture
1. `migrate --dry-run` gives a report that matches `expected.json` (counts per rule D1-D12).
2. `migrate` runs twice. The second run makes 0 changes (row hash diff = empty). That is the idempotency test.
3. `verify` passes: score totals, EXP, file counts.
4. Auth: each `passwords.json` entry verifies through the Better Auth `verify` function, and wrong passwords fail.
5. Scale `large`: rows/s and total time are recorded, to feed the downtime estimate.
