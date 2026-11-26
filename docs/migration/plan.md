# Migration plan: noppakao (Mongo 7 + GridFS) -> coe-ctf (Postgres/Prisma + MinIO)

Status: written **without production access**. Everything marked *(assumption)* must be confirmed with `questions.md`.
Field-level rules: `mapping.md`. Test data: `fixtures-plan.md`.

## 1. Approach in one paragraph
Always read from a **mongodump snapshot restored into a local/staging Mongo 7**, never from prod live. Write to Postgres with deterministic ids and `INSERT ... ON CONFLICT (id) DO UPDATE`, so each run converges to the same state. Copy GridFS to MinIO with content-addressed checks, so the copy is skip-if-present. Finish with a verification step whose row counts and score totals must equal the Mongo-side numbers before cutover is allowed.

## 2. Ids
- `id = uuidv5(NAMESPACE_COE_CTF_LEGACY, "<collection>:" + objectIdHex)`. The namespace is a fixed UUID committed in the script.
  - Deterministic: FKs can be computed **without lookups**, re-runs hit the same rows, and dumps taken on different days map to the same ids.
  - The collection prefix keeps ids unique across tables. The merged `organizations` collection uses one prefix.
- Every table also gets `legacyId Char(24) @unique`, kept indefinitely so support can trace records and old URLs can redirect (`/events/<oid>` -> new id).
- Rows created by the migration itself (Accounts derived from users, Enrollments from `users.enrolled_course`, TeamMember) use v5 ids of a composite key, e.g. `"account-credential:" + userOid`, `"team_member:" + teamOid + ":" + userOid`.
- Better Auth `User.id` is a `String`, so the UUID string fits. The Better Auth config must use `advanced.database.generateId: "uuid"` (or a function), so new users look the same. **Coordinate with packages/db.**
- The new app must never generate v5 ids in that namespace (it uses v4/v7), so there are no collisions.

## 3. Order (FK-safe)
```
0  prisma migrate deploy (schema)       + raw SQL: quarantine table, migration_run table
1  StoredFile + MinIO copy (fs, media)   (no FKs; can pre-sync days before cutover)
2  Organization (merged)                 createdBy/updatedBy deferred -> pass 2
3  User                                  -> Organization, StoredFile
4  Account (credential + oauth-derived)  -> User
5  backfill Organization.createdById/updatedById (pass 2)
6  Category                              -> User
7  Media                                 -> User, StoredFile
8  Challenge                             -> Category, User
9  ChallengeResource                     -> Challenge, StoredFile
10 CourseType
11 Course                                -> User, CourseType, Media
12 CourseContent                         -> Course, Media, Challenge
13 Enrollment (enroll_course + users.enrolled_course)
14 CourseProgress (transaction_course)   -> Course, CourseContent, Challenge, User
15 Event                                 -> User
16 EventChallenge                        -> Event, Challenge
17 Team + TeamMember                     -> Event, User, StoredFile
18 EventParticipant (event_roles)        -> Event, User
19 EventCompetitor                       -> Event, Team, User
20 Submission (transactions)             -> Event, EventChallenge, Team, User
21 LevelThreshold (configs)
22 post: CHECK constraints (NOT VALID -> VALIDATE), partial unique first-blood index, sequences n/a (uuid)
23 verification
```
Alternative to the two passes for audit columns: create FKs `DEFERRABLE INITIALLY DEFERRED` (raw SQL) and load in one transaction. The two-pass approach is simpler and works with the FKs Prisma generates.

## 4. Script design
- **Language:** TypeScript on Bun inside the monorepo (`packages/migrate` or `scripts/migrate`). Deps: `mongodb` driver (read snapshot, `GridFSBucket`), `pg`, `@aws-sdk/client-s3` (MinIO).
- **Recommendation: write with raw SQL through `pg`, not the Prisma client.** Reasons:
  1. Re-runnability needs `ON CONFLICT DO UPDATE`. Prisma `createMany` only offers `skipDuplicates` (`DO NOTHING`), so cleaned values would never be refreshed. Per-row `upsert` costs one round-trip per document.
  2. Speed: multi-row `INSERT ... SELECT * FROM unnest($1::uuid[], $2::text[], ...) ON CONFLICT ...` in batches of 1-5k, or `COPY` into a temp staging table followed by one upsert. `transactions` is the largest collection *(assumption)*.
  3. Raw SQL is needed anyway: the partial unique index, CHECK `NOT VALID`/`VALIDATE`, the quarantine table, the verification queries.
  - Keep Prisma as the **schema authority** (`prisma migrate deploy` runs first), and use generated Prisma **types** for row shapes so a schema rename breaks the script at compile time. Prisma field names are camelCase and column names follow `@map`; the script uses **column** names. Add a startup check that queries `information_schema.columns` for every column the script writes.
- Per collection: `stream cursor (batch 1000, sort _id) -> normalise (refId, enum map, dates) -> validate -> {rows, quarantine, report} -> upsert batch`. Each collection runs in one Postgres transaction, or one per N batches if it is large.
- `--dry-run`: does everything except COMMIT (`ROLLBACK` at the end), then prints the report: counts read / written / quarantined / per cleaning rule D1-D12.
- `--only <collection>` and `--from <step>` allow resuming.
- `migration_run(id, started_at, snapshot_name, step, status, counts jsonb)` gives an audit trail.
- Output: `report-<run>.json` + `report-<run>.md` (quarantine summary for the PO).
- Deletes: if a re-run against a **newer** snapshot finds a legacy row gone (hard deletes exist: `web/views/media.py:122`, `web/views/admin/events.py:382`), delete target rows whose `legacyId` is not in the snapshot set. Do this only behind the `--prune` flag.

## 5. Passwords (Flask-Bcrypt -> Better Auth)
Facts from the legacy code:
- New hashes: `Bcrypt().generate_password_hash(pw)` gives `$2b$12$...` (default rounds 12, no `BCRYPT_HANDLE_LONG_PASSWORDS` config, so raw bcrypt with 72-byte truncation) (`users.py:200-204`, `web/views/admin/accounts.py:136`).
- Fallback: `check_password` falls back to **werkzeug** `check_password_hash` when bcrypt raises `ValueError` (`users.py:206-220`). So some users may hold `pbkdf2:sha256:<iter>$<salt>$<hex>` or `scrypt:<n>:<r>:<p>$<salt>$<hex>` strings *(assumption: older hashes, count via Q9)*.
- OAuth-only users have `b""`.

Better Auth: credential passwords live in `Account.password` (`providerId = "credential"`, `accountId = user.id`). Its default hasher is scrypt and **does not verify bcrypt**, but `emailAndPassword.password = { hash, verify }` can be overridden. Plan:
```ts
emailAndPassword: { enabled: true, password: {
  hash: (pw) => Bun.password.hash(pw),            // argon2id for new/changed passwords
  verify: async ({ hash, password }) => {
    if (hash.startsWith("$2"))        return Bun.password.verify(password, hash);   // bcrypt $2a/$2b/$2y
    if (hash.startsWith("$argon2"))   return Bun.password.verify(password, hash);
    if (hash.startsWith("pbkdf2:"))   return verifyWerkzeugPbkdf2(hash, password);  // node:crypto pbkdf2 + timingSafeEqual
    if (hash.startsWith("scrypt:"))   return verifyWerkzeugScrypt(hash, password);  // node:crypto scrypt
    return false;
  } } }
```
- The migration copies the hash string verbatim. No user-facing reset is needed for bcrypt users.
- Optional: rehash on login. In a `hooks.after` on `/sign-in/email`, if the stored hash is not argon2, re-hash the submitted password and update the Account. Recommended: it lets the werkzeug branch be deleted later.
- Unknown format or decode failure: no credential Account, plus `User.mustResetPassword = true`. The PO picks the email campaign.
- Test the bcrypt 72-byte truncation and non-ASCII (Thai) passwords in fixtures. Bun's bcrypt verify must match Python bcrypt on `$2b$`, and `fixtures-plan.md` covers that check.
- Verify the Better Auth option names against the installed version when packages/auth lands *(I wrote these from documentation memory; check them)*.

## 6. OAuth (OAuth2Token, users.resources)
- **Do not migrate `oauth2_tokens`.** The tokens are short-lived, `expires` is corrupt (about 1970, `web/oauth2.py:271`), refresh is broken (`web/oauth2.py:20`), and the new app only needs login, not API access on the user's behalf. Users re-authorise on their first login.
- **Do migrate identity links** so that a returning OAuth user lands on the *same* account:
  - From `users.resources[provider]`, create `Account { providerId, accountId }`, where accountId = google `sub` / facebook `id` / line `sub` / psu `username` / engpsu `username` *(the key names are an assumption: Q12 shows real keys)*. Leave tokens null.
  - Fallback if no stable id: Better Auth `account.accountLinking { enabled: true, trustedProviders: ["google", "psu", "engpsu"] }` links by verified email on first login. **PO decision** (security: only trust providers that verify email).
- psu/engpsu need Better Auth's `genericOAuth` plugin with the same client ids and **new redirect URIs registered with PSU** (cutover checklist item).
- Keep `resources` as `legacyOauthProfiles jsonb` only if the PO agrees (PII).

## 7. GridFS -> MinIO
- Buckets in Mongo: `fs` (avatar, team picture, challenge resource, org image/logo) and `media` (`media.py:8`).
- Copy is **driven by `*.files`, not by references**, so orphans are found too:
  1. For each `fs.files` / `media.files` doc: `key = "legacy/{bucket}/{oid}/{sanitize(filename)}"` (immutable, independent of the owning entity, so re-parenting needs no move).
  2. `HEAD` the key. If it exists with `size == length` and metadata `sha256` set, skip. Otherwise stream `openDownloadStream(oid)` -> sha256 -> `PutObject` (multipart > 16 MB) with `Content-Type` = `contentType` ?? sniffed, and `x-amz-meta-legacy-id`.
  3. Upsert `StoredFile`.
  4. Entities then point to `StoredFile` by `uuidv5("file:" + oid)`.
- MinIO bucket: one private bucket, served through the API (`/files/:id`) with ACL checks. Challenge resources must not leak before an event starts, and the legacy code checks ACL in views.
- Orphans (files with no referencing doc): copy them under the same prefix and mark `StoredFile.orphan = true`. Delete after 90 days unless the PO says otherwise.
- Broken files (missing chunks, `length` != sum(chunks)): report them and do not create a `StoredFile`. The owning FK becomes null (D11).
- `media.is_encrypted = true`: copy the bytes as-is. They are unreadable until someone re-implements `EncryptedManager`, which is missing from the legacy code. Flag to the PO.
- Pre-sync: GridFS files are immutable (`.replace()` writes a new file id), so a full copy can run days before cutover. At cutover only files with `_id > lastSyncedOid` need copying.
- Embedded URLs inside `challenge.description` / `course_content.content` (e.g. `/media/<id>/download/<name>`, `/courses/<id>/image...`): rewrite them with the regexes from Q16, or keep a redirect route in the new app. A redirect route is the lazier option and safer for missed cases.

## 8. Verification (must all pass on a dry-run of the final snapshot)
Run the Mongo queries against the snapshot and the SQL against Postgres, then diff them automatically in the script.

1. **Row counts** per collection: `mongo count = pg count + quarantined + intentionally merged/dropped` (each as a number in the report).
2. **Score totals per event** (copy-verbatim rule means these must be equal *exactly*):
   ```js
   // mongosh
   db.transactions.aggregate([{ $group: { _id: "$event", total: { $sum: "$score" }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }])
   ```
   ```sql
   SELECT e.legacy_id, sum(s.score) total, count(*) n FROM submission s JOIN event e ON e.id = s.event_id GROUP BY 1 ORDER BY 1;
   ```
   Quarantined submissions are counted separately and must make up the difference exactly.
3. **Per-user score per event** (legacy `competitor_score`, `events.py:265-291`, is a plain sum per user):
   ```js
   db.transactions.aggregate([{ $group: { _id: { e: "$event", u: "$user" }, s: { $sum: "$score" } } }])
   ```
4. **Per-team score per event** with the legacy formula (`events.py:293-358`): for non-fail rows take max(score) per (event_challenge, status, type); for fail rows take min(score); then sum.
   ```js
   db.transactions.aggregate([
     { $match: { team: { $ne: null } } },
     { $group: { _id: { e: "$event", t: "$team", ec: "$event_challenge", st: "$status", ty: "$type" },
                 s: { $max: "$score" }, smin: { $min: "$score" } } },
     { $project: { k: { e: "$_id.e", t: "$_id.t" }, v: { $cond: [{ $eq: ["$_id.st", "fail"] }, "$smin", "$s"] } } },
     { $group: { _id: "$k", total: { $sum: "$v" } } }])
   ```
   ```sql
   SELECT event_id, team_id, sum(v) FROM (
     SELECT event_id, team_id, CASE WHEN status='fail' THEN min(score) ELSE max(score) END v
     FROM submission WHERE team_id IS NOT NULL GROUP BY event_id, team_id, event_challenge_id, status, type) x
   GROUP BY 1,2;
   ```
5. **Leaderboard top 20 per event**: identical ordering (score desc, last submission asc).
6. **Course EXP per user** (`users.py:42-69`): sum of `course_content.exp_` over `transaction_course` rows with result = success. Equal per user.
7. **Files**: count and sum(length) per bucket = `StoredFile` count and sum(size). 100% of keys HEAD OK. Sample 1% for a full sha256 re-read.
8. **FK sanity**: no orphan FKs (guaranteed by constraints). Every quarantine row has a reason.
9. **Auth smoke test**: log in with 3 known test accounts per hash type in staging (needs volunteers or admin-reset accounts).
10. **Spot check**: 10 random users / events / courses compared side by side in both UIs.

## 9. Rollback
- Mongo and GridFS are **read-only sources**. The migration never writes to them, so rollback means pointing DNS / the reverse proxy back at the Flask app and lifting its maintenance mode.
- Before the go/no-go point (writes not yet opened on the new app): rollback is free.
- After writes open: rollback loses new-app writes. Mitigation: a short hyper-care window (for example 24h) in which the PO accepts that rollback = data loss, or a small export script for new Submissions/Users written by legacyId-less rows. Do not schedule cutover **during an event**.
- Postgres: `pg_dump` immediately after migration (the "T0" baseline) and keep it.

## 10. Downtime estimate
Unknown until Q1-Q5. Rough model: total = freeze + final dump/restore + migrate + verify + DNS.
- *(Assumption: < 1 GB documents, < 10 GB GridFS, which suits a university CTF.)* Dump/restore takes about 5 min. Migration about 5 min at roughly 5-10k rows/s with batched upserts. Verification about 5 min. With GridFS pre-synced, the delta is minimal. **Target: 30-60 min read-only window.** Re-estimate after a timed dry-run on the real snapshot.

## 11. Cutover checklist
**T-14d**
- [ ] Access granted. Run `questions.md` and fill in the answers. Re-estimate the size and update this plan.
- [ ] Full snapshot (`mongodump --archive --gzip`, **not** the filtered backup: `backup_mongodb_filtered` uses an unrelated project's collection list and date fields (`scripts/backup-mongodb.py:52-61,204-212`), so it would drop most CTF data).
- [ ] Dry-run on the snapshot. PO reviews the quarantine report and decisions (`questions.md` §PO).
- [ ] GridFS full pre-sync to MinIO.
- [ ] Register new OAuth redirect URIs (Google, Facebook, LINE, PSU, EngPSU).
**T-2d**
- [ ] Timed dry-run on a fresh snapshot. All verification passes. Make the go/no-go call.
- [ ] Announce the maintenance window. Confirm no event is running or scheduled.
**T0**
- [ ] Put the legacy app in maintenance / read-only (stop the `web` container or put a proxy 503 page in front of it; keep `mongodb` up).
- [ ] Final `mongodump`, restore it to the migration Mongo, and record `snapshot_name`.
- [ ] GridFS delta sync.
- [ ] `migrate --all`, then `verify`. **Stop on any mismatch.**
- [ ] `pg_dump` the T0 baseline.
- [ ] Switch DNS / proxy. Run smoke tests (login per hash type, OAuth login, leaderboard, file download, course page).
- [ ] Open writes.
**T+1..7d**
- [ ] Watch login failures (hash-format branches) and password-reset volume.
- [ ] Keep Mongo and the snapshot read-only for at least 90 days *(PO: retention)*.
- [ ] Legacy URL redirects (`legacyId` lookup) live.
