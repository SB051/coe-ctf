// Legacy noppakao (Mongo + GridFS) -> coe-ctf (Postgres + S3). See docs/migration/ for the field rules.
//
//   bun scripts/migrate-legacy.ts [--dry-run] [--skip-files] [--yes]
//
// env: DATABASE_URL, S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY, S3_REGION,
//      MONGO_URL (default mongodb://127.0.0.1:27099/noppakaodb)
//
// DESTRUCTIVE: truncates every content/user table before loading (one transaction; --dry-run rolls back).
// Idempotent: ids are uuidv5 of the Mongo ObjectId, so re-running reproduces the same rows. Mongo is only read.
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { Binary, DBRef, GridFSBucket, MongoClient, ObjectId, type Db, type Document } from "mongodb";
import { createPrisma } from "../src/index";

const args = new Set(process.argv.slice(2));
const DRY = args.has("--dry-run");
const SKIP_FILES = args.has("--skip-files");
const MONGO_URL = process.env.MONGO_URL ?? "mongodb://127.0.0.1:27099/noppakaodb";
const prisma = createPrisma();

// ---------- helpers ----------
const NS = "6f1c3a0e-7d52-4b8a-9c41-0e2b5d9f7a13"; // fixed namespace; never change
function uuid5(name: string): string {
  const ns = Buffer.from(NS.replace(/-/g, ""), "hex");
  const h = createHash("sha1").update(ns).update(name).digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}
// RFC 4122 appendix B style check: uuid5(dns-ns, "www.example.com") is known; our NS differs, so assert determinism + format.
if (uuid5("x") !== uuid5("x") || !/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(uuid5("users:1"))) throw new Error("uuid5 broken");

const id = (collection: string, oid: unknown) => uuid5(`${collection}:${String(oid)}`);
/** DBRef | ObjectId | {$id} | undefined -> hex string | undefined */
function ref(v: unknown): string | undefined {
  if (v == null) return undefined;
  if (v instanceof DBRef) return v.oid.toString();
  if (v instanceof ObjectId) return v.toHexString();
  const o = v as { $id?: unknown; oid?: unknown };
  if (o.$id != null) return String(o.$id);
  if (o.oid != null) return String(o.oid);
  return typeof v === "string" ? v : undefined;
}
const str = (v: unknown, max?: number) => {
  const s = typeof v === "string" ? v : v == null ? "" : String(v);
  return max ? s.slice(0, max) : s;
};
const MS_H = 3_600_000;
// Legacy app wrote naive Bangkok wall-clock as if UTC (+7h), except 2026-04-03..23 when its host ran in UTC.
const UTC_FROM = Date.parse("2026-04-03T10:00:00Z");
const UTC_TO = Date.parse("2026-04-23T09:00:00Z");
function ts(v: unknown): Date | undefined {
  if (!(v instanceof Date) || Number.isNaN(+v)) return undefined;
  return +v >= UTC_FROM && +v <= UTC_TO ? v : new Date(+v - 7 * MS_H);
}
/** Admin-typed form dates (event windows): Bangkok wall clock stored as UTC, always -7h. */
const formDate = (v: unknown) => (v instanceof Date && !Number.isNaN(+v) ? new Date(+v - 7 * MS_H) : undefined);
const oidTime = (oid: unknown) => new Date(parseInt(String(oid).slice(0, 8), 16) * 1000);

const report: Record<string, unknown> = { startedAt: new Date().toISOString(), dryRun: DRY };
const notes: Record<string, string[]> = {};
const note = (k: string, m: string) => (notes[k] ??= []).push(m);
const counts: Record<string, { read: number; written: number }> = {};
const cnt = (k: string, read: number, written: number) => (counts[k] = { read, written });

const safe = (name: string) =>
  name.normalize("NFKD").replace(/[^\w.\-]+/g, "_").replace(/_+/g, "_").slice(-120) || "file";
type Area = "avatars" | "challenges" | "media" | "teams" | "organizations";
const fileKey = (area: Area, owner: string, oid: string, name: string) => `${area}/${owner}/legacy-${oid}-${safe(name)}`;

// ---------- S3 ----------
const s3 = new S3Client({
  region: process.env.S3_REGION ?? "us-east-1",
  endpoint: process.env.S3_ENDPOINT,
  forcePathStyle: true,
  credentials: { accessKeyId: process.env.S3_ACCESS_KEY ?? "", secretAccessKey: process.env.S3_SECRET_KEY ?? "" },
});
const BUCKET = process.env.S3_BUCKET ?? "coe-ctf";
type FileMeta = { bucket: "fs" | "media" | "images"; oid: ObjectId; key: string; contentType: string; size: number; filename: string };
const wanted = new Map<string, FileMeta>(); // key -> meta (dedup)

async function copyFiles(db: Db) {
  const buckets = new Map<string, GridFSBucket>();
  const get = (b: string) => buckets.get(b) ?? (buckets.set(b, new GridFSBucket(db, { bucketName: b })), buckets.get(b)!);
  let done = 0, skipped = 0, failed = 0;
  const queue = [...wanted.values()];
  async function worker() {
    for (let f = queue.pop(); f; f = queue.pop()) {
      try {
        const head = await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: f.key })).catch(() => null);
        if (head && Number(head.ContentLength) === f.size) { skipped++; continue; }
        const chunks: Buffer[] = [];
        for await (const c of get(f.bucket).openDownloadStream(f.oid)) chunks.push(c as Buffer);
        const body = Buffer.concat(chunks);
        if (body.length !== f.size) throw new Error(`size ${body.length} != ${f.size}`);
        await s3.send(new PutObjectCommand({ Bucket: BUCKET, Key: f.key, Body: body, ContentType: f.contentType, Metadata: { "legacy-id": f.oid.toHexString() } }));
        done++;
      } catch (e) {
        failed++;
        note("files", `copy failed ${f.bucket}/${f.oid}: ${String(e).slice(0, 120)}`);
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker));
  console.log(`files: uploaded ${done}, already present ${skipped}, failed ${failed}`);
  report.files = { uploaded: done, skipped, failed, total: wanted.size };
  return failed;
}

// ---------- main ----------
const mongo = await MongoClient.connect(MONGO_URL);
const db = mongo.db();
const all = async (c: string) => db.collection(c).find({}).sort({ _id: 1 }).toArray() as Promise<Document[]>;
const [uRows, orgRows, catRows, chRows, resRows, mediaRows, ctRows, courseRows, ccRows, enrRows, tcRows, evRows, ecRows, erRows, compRows, teamRows, txRows, cfgRows] =
  await Promise.all(["users", "organizations", "categories", "challenges", "challenge_resources", "media", "course_type", "course", "course_content", "enroll_course", "transaction_course", "events", "event_challenges", "event_roles", "event_competitors", "teams", "transactions", "configs"].map(all));
const gfs = async (b: string) => new Map((await all(`${b}.files`)).map((f) => [f._id.toHexString(), f]));
const [fsFiles, mediaFiles, imageFiles] = await Promise.all([gfs("fs"), gfs("media"), gfs("images")]);

function useFile(bucket: FileMeta["bucket"], files: Map<string, Document>, rawId: unknown, area: Area, owner: string): { key: string; meta: Document } | null {
  const oid = ref(rawId);
  const meta = oid ? files.get(oid) : undefined;
  if (!oid || !meta) return null;
  const filename = str(meta.filename) || "file";
  const key = fileKey(area, owner, oid, filename);
  wanted.set(key, { bucket, oid: new ObjectId(oid), key, contentType: str(meta.contentType) || "application/octet-stream", size: Number(meta.length), filename });
  return { key, meta };
}

// ----- users -----
const userIds = new Set<string>();
const usedUsernames = new Set<string>();
const usedEmails = new Set<string>();
const usedDisplay = new Set<string>();
const orgIds = new Set(orgRows.map((o) => o._id.toHexString()));
const userData: Array<Record<string, unknown>> = [];
const accountData: Array<Record<string, unknown>> = [];
const hashKinds: Record<string, number> = {};
for (const u of uRows) {
  const oid = u._id.toHexString();
  const uid = id("users", oid);
  userIds.add(oid);
  const orig = str(u.username).trim() || oid;
  let username = orig.toLowerCase().slice(0, 64);
  if (usedUsernames.has(username)) {
    const alt = `${username.slice(0, 59)}-${oid.slice(-4)}`;
    note("users.username", `case-insensitive duplicate "${orig}" (${oid}) -> "${alt}"`);
    username = alt;
  }
  usedUsernames.add(username);
  let email = str(u.email).trim().toLowerCase().slice(0, 128);
  if (!email || usedEmails.has(email)) {
    const alt = `${oid}@users.invalid`;
    note("users.email", `${email ? "duplicate" : "empty"} email "${email}" (${oid}, ${orig}) -> ${alt}`);
    email = alt;
  }
  usedEmails.add(email);
  let name = str(u.display_name).trim().slice(0, 255);
  if (name && usedDisplay.has(name.toLowerCase())) {
    note("users.display_name", `duplicate display name "${name}" (${oid}, ${orig}) -> "" (user picks a new one at /setup)`);
    name = "";
  }
  if (name) usedDisplay.add(name.toLowerCase());
  const g = (u.resources as Document | undefined)?.google as Document | undefined;
  const roles = [...new Set((Array.isArray(u.roles) ? u.roles.flat(2) : []).map(String))].filter((r) => ["admin", "staff", "user"].includes(r));
  const avatar = useFile("fs", fsFiles, u.avatar, "avatars", uid);
  const orgOid = ref(u.organization);
  userData.push({
    id: uid, legacyId: oid, name, email, emailVerified: g?.email_verified === true, image: str(u.picture_url) || null,
    username, displayUsername: orig.slice(0, 64), firstName: str(u.first_name, 128), lastName: str(u.last_name, 128),
    phoneNumber: str(u.phone_number, 10), avatarKey: avatar?.key ?? null, roles: roles.length ? roles : ["user"],
    status: u.status === "disactive" ? "suspended" : u.status === "unregistered" ? "unregistered" : "active",
    organizationId: orgOid && orgIds.has(orgOid) ? id("organizations", orgOid) : null,
    resources: (u.resources as object) ?? {}, lastLoginAt: ts(u.last_login_date) ?? null,
    createdAt: ts(u.created_date) ?? oidTime(oid), updatedAt: ts(u.updated_date) ?? ts(u.created_date) ?? oidTime(oid),
  });
  const pw = u.password instanceof Binary ? Buffer.from(u.password.buffer).toString("utf8") : str(u.password);
  if (pw) {
    const kind = pw.startsWith("$2") ? "bcrypt" : pw.startsWith("$argon2") ? "argon2" : pw.split(":")[0] === "pbkdf2" || pw.startsWith("scrypt:") ? "werkzeug" : "unknown";
    hashKinds[kind] = (hashKinds[kind] ?? 0) + 1;
    if (kind === "werkzeug" || kind === "unknown") note("users.password", `${kind} hash for ${orig} (${oid}): user must reset`);
    accountData.push({ id: id("account-credential", oid), accountId: uid, providerId: "credential", userId: uid, password: pw, createdAt: ts(u.created_date) ?? oidTime(oid) });
  }
  if (g?.sub) accountData.push({ id: id("account-google", oid), accountId: String(g.sub), providerId: "google", userId: uid, createdAt: ts(u.created_date) ?? oidTime(oid) });
}
report.passwordHashes = hashKinds;
const U = (v: unknown) => { const o = ref(v); return o && userIds.has(o) ? id("users", o) : null; };
const ts0 = (d: Document, ...f: string[]) => { for (const k of f) { const t = ts(d[k]); if (t) return t; } return oidTime(d._id); };
const audit = (d: Document) => ({ createdById: U(d.created_by), updatedById: U(d.updated_by), createdAt: ts0(d, "created_date", "create_date"), updatedAt: ts0(d, "updated_date", "created_date", "create_date") });
const status = (v: unknown) => (v === "disactive" || v === "trash" ? "deleted" : "active");

// ----- organizations -----
const orgData = orgRows.map((o) => {
  const oid = o._id.toHexString(), oidU = id("organizations", oid);
  const img = useFile("images", imageFiles, o.image ?? o.logo, "organizations", oidU);
  return { id: oidU, legacyId: oid, name: str(o.name, 255), description: str(o.description), province: str(o.provice ?? o.province), imageKey: img?.key ?? null, status: status(o.status),
    createdAt: ts0(o, "created_date"), updatedAt: ts0(o, "updated_date", "created_date"), _cb: U(o.created_by), _ub: U(o.last_updated_by ?? o.updated_by) };
});

// ----- categories / challenges / resources -----
const catIds = new Set(catRows.map((c) => c._id.toHexString()));
const categoryData = catRows.map((c) => ({ id: id("categories", c._id), legacyId: c._id.toHexString(), name: str(c.name, 50), status: status(c.status), ...audit(c) }));
const chIds = new Set(chRows.map((c) => c._id.toHexString()));
const challengeData = chRows.map((c) => {
  const cat = ref(c.category);
  return { id: id("challenges", c._id), legacyId: c._id.toHexString(), name: str(c.name, 256), description: str(c.description), categoryId: cat && catIds.has(cat) ? id("categories", cat) : null,
    hardLevel: ["easy", "medium", "hard"].includes(c.hard_level) ? c.hard_level : null, hint: str(c.hint), answer: str(c.answer, 512),
    answerType: c.answer_type === "plaintext" ? "plaintext" : "flag", challengeUrl: str(c.challenge_url), status: status(c.status), ...audit(c) };
});
const resourceData: Array<Record<string, unknown>> = [];
for (const r of resRows) {
  const ch = ref(r.challenge);
  if (!ch || !chIds.has(ch)) { note("challenge_resources", `skipped ${r._id}: challenge missing`); continue; }
  const f = useFile("fs", fsFiles, r.file, "challenges", id("challenges", ch));
  if (!f) { note("challenge_resources", `skipped ${r._id}: GridFS file missing`); continue; }
  resourceData.push({ id: id("challenge_resources", r._id), legacyId: r._id.toHexString(), challengeId: id("challenges", ch), fileKey: f.key, fileName: str(f.meta.filename) || "file",
    contentType: str(f.meta.contentType) || "application/octet-stream", size: Number(f.meta.length), status: status(r.status), ...audit(r) });
}

// ----- media -----
const mediaIds = new Set<string>();
const mediaData: Array<Record<string, unknown>> = [];
for (const m of mediaRows) {
  const owner = U(m.owner);
  const f = useFile("media", mediaFiles, m.file, "media", owner ?? "legacy");
  if (!f) { note("media", `skipped ${m._id}: GridFS file missing`); continue; }
  mediaIds.add(m._id.toHexString());
  mediaData.push({ id: id("media", m._id), legacyId: m._id.toHexString(), fileKey: f.key, name: str(m.name) || str(f.meta.filename), type: m.type === "file" ? "file" : "image",
    contentType: str(f.meta.contentType) || "application/octet-stream", size: Number(f.meta.length), isEncrypted: m.is_encrypted === true,
    ipAddress: str(m.ip_address) || "0.0.0.0", ownerId: owner, status: status(m.status), createdAt: ts0(m, "created_date"), updatedAt: ts0(m, "updated_date", "created_date") });
}
const M = (v: unknown) => { const o = ref(v); return o && mediaIds.has(o) ? id("media", o) : null; };

// ----- courses -----
const ctIds = new Set(ctRows.map((c) => c._id.toHexString()));
const courseTypeData = ctRows.map((c) => ({ id: id("course_type", c._id), legacyId: c._id.toHexString(), name: str(c.name, 255) || "(unnamed)", status: status(c.status), ...audit(c) }));
const courseIds = new Set<string>();
const courseData: Array<Record<string, unknown>> = [];
for (const c of courseRows) {
  const owner = U(c.owner), type = ref(c.type);
  if (!owner || !type || !ctIds.has(type)) { note("course", `skipped ${c._id}: owner/type missing`); continue; }
  courseIds.add(c._id.toHexString());
  courseData.push({ id: id("course", c._id), legacyId: c._id.toHexString(), name: str(c.name, 255) || "(unnamed)", description: str(c.description), level: str(c.level), ownerId: owner, typeId: id("course_type", type), coverMediaId: M(c.cover_image), status: status(c.status), ...audit(c) });
}
const contentIds = new Set<string>();
const contentData: Array<Record<string, unknown>> = [];
const byCourse = new Map<string, Document[]>();
for (const c of ccRows) { const k = ref(c.course); if (k && courseIds.has(k)) (byCourse.get(k) ?? byCourse.set(k, []).get(k)!).push(c); else note("course_content", `skipped ${c._id}: course missing`); }
for (const [course, rows] of byCourse) {
  rows.sort((a, b) => (a.index ?? 1e9) - (b.index ?? 1e9) || +a._id.getTimestamp() - +b._id.getTimestamp());
  let pos = 0;
  for (const c of rows) {
    pos += 1; // legacy index is unique per course here; renumber 1..n keeps order and satisfies the EXCLUDE constraint
    if (c.index !== pos) note("course_content.position", `course ${course}: ${c._id} index ${c.index} -> ${pos}`);
    const q = ref(c.course_question);
    contentIds.add(c._id.toHexString());
    contentData.push({ id: id("course_content", c._id), legacyId: c._id.toHexString(), courseId: id("course", course), type: ["header", "section", "question"].includes(c.type) ? c.type : "section",
      exp: Number(c.exp_ ?? 0) || 0, position: pos, header: str(c.header), headerDescription: str(c.header_description), headerMediaId: M(c.header_image), content: str(c.content),
      questionChallengeId: q && chIds.has(q) ? id("challenges", q) : null, status: status(c.status), ...audit(c) });
  }
}
// enrollments: enroll_course rows + users.enrolled_course entries without a row
const enrByKey = new Map<string, Record<string, unknown>>();
for (const e of enrRows) {
  const u = U(e.user), c = ref(e.course);
  if (!u || !c || !courseIds.has(c)) { note("enroll_course", `skipped ${e._id}: user/course missing`); continue; }
  const key = `${u}:${c}`, prev = enrByKey.get(key);
  const row = { id: id("enroll_course", e._id), legacyId: e._id.toHexString(), userId: u, courseId: id("course", c), position: Number(e.index ?? 1) || 1, lastAccessedAt: ts0(e, "last_accessed", "updated_date", "created_date"),
    status: status(e.status), createdAt: ts0(e, "created_date"), updatedAt: ts0(e, "updated_date", "created_date") };
  if (prev) { note("enroll_course", `duplicate (${key}) ${e._id}: kept ${prev.legacyId}, max position`); prev.position = Math.max(prev.position as number, row.position); continue; }
  enrByKey.set(key, row);
}
for (const u of uRows) for (const c of Array.isArray(u.enrolled_course) ? u.enrolled_course : []) {
  const cid = ref(c), uid = id("users", u._id);
  if (!cid || !courseIds.has(cid) || enrByKey.has(`${uid}:${cid}`)) continue;
  enrByKey.set(`${uid}:${cid}`, { id: id("enroll-list", `${u._id}:${cid}`), legacyId: null, userId: uid, courseId: id("course", cid), position: 1, lastAccessedAt: ts0(u, "created_date"), status: "active", createdAt: ts0(u, "created_date"), updatedAt: ts0(u, "created_date") });
  note("enroll_course.from_list", `enrollment created from users.enrolled_course for ${u._id} course ${cid}`);
}
const enrollmentData = [...enrByKey.values()];
const courseTxData: Array<Record<string, unknown>> = [];
const succSeen = new Set<string>();
for (const t of tcRows) {
  const user = U(t.created_by), content = ref(t.course_content), course = ref(t.course);
  if (!user || !content || !contentIds.has(content) || !course || !courseIds.has(course)) { note("transaction_course", `skipped ${t._id}: ref missing`); continue; }
  const result = t.result === "failed" ? "failed" : "success";
  if (result === "success") { const k = `${content}:${user}`; if (succSeen.has(k)) { note("transaction_course", `duplicate success ${t._id} dropped`); continue; } succSeen.add(k); }
  const q = ref(t.course_question);
  courseTxData.push({ id: id("transaction_course", t._id), legacyId: t._id.toHexString(), type: t.type === "question" ? "question" : "section", courseId: id("course", course), contentId: id("course_content", content),
    questionChallengeId: q && chIds.has(q) ? id("challenges", q) : null, userId: user, result, answer: "", status: status(t.status), createdAt: ts0(t, "create_date", "created_date") });
}

// ----- events -----
const eventIds = new Set(evRows.map((e) => e._id.toHexString()));
const eventData = evRows.map((e) => {
  const s = formDate(e.started_date) ?? oidTime(e._id), en = formDate(e.ended_date) ?? s;
  const rs = formDate(e.register_started_date) ?? s, re = formDate(e.register_ended_date) ?? en;
  const ps = formDate(e.publish_started_date ?? e.publish_date) ?? s, pe = formDate(e.publish_ended_date) ?? en;
  return { id: id("events", e._id), legacyId: e._id.toHexString(), code: str(e.code, 256), name: str(e.name, 256), description: str(e.description), type: e.type === "team" ? "team" : "solo", flagPrefix: str(e.flag_prefix),
    startedAt: s, endedAt: en, registerStartedAt: rs, registerEndedAt: re, publishStartedAt: ps, publishEndedAt: pe, status: status(e.status), ...audit(e) };
});
// event_challenges: unique (event, challenge) across ALL statuses -> merge duplicates, repoint ledger rows
const ecWinner = new Map<string, Document>(); // "event:challenge" -> winning row
const ecMap = new Map<string, string>(); // legacy ec oid -> winner oid
for (const e of ecRows) {
  const ev = ref(e.event), ch = ref(e.challenge);
  if (!ev || !ch || !eventIds.has(ev) || !chIds.has(ch)) { note("event_challenges", `skipped ${e._id}: event/challenge missing`); continue; }
  const k = `${ev}:${ch}`, w = ecWinner.get(k);
  const better = !w || (e.status === "active" && w.status !== "active") || (e.status === w.status && +e._id.getTimestamp() > +w._id.getTimestamp());
  if (better) ecWinner.set(k, e);
}
for (const e of ecRows) { const k = `${ref(e.event)}:${ref(e.challenge)}`; const w = ecWinner.get(k); if (w) ecMap.set(e._id.toHexString(), w._id.toHexString()); }
const ecData: Array<Record<string, unknown>> = [];
for (const e of ecWinner.values()) {
  const fix = (n: unknown, sign: 1 | -1) => { const v = Number(n ?? 0) || 0; return sign === 1 ? Math.max(0, v) : -Math.abs(v); };
  const row = { fb: fix(e.first_blood_score, 1), su: fix(e.success_score, 1), hi: fix(e.hint_score, -1), fa: fix(e.fail_score, -1) };
  if (row.fb !== Number(e.first_blood_score ?? 0) || row.su !== Number(e.success_score ?? 0) || row.hi !== Number(e.hint_score ?? 0) || row.fa !== Number(e.fail_score ?? 0))
    note("event_challenges.sign", `${e._id} (${e.status}) scores [${e.first_blood_score},${e.success_score},${e.hint_score},${e.fail_score}] -> [${row.fb},${row.su},${row.hi},${row.fa}] (ledger rows keep original scores)`);
  ecData.push({ id: id("event_challenges", e._id), legacyId: e._id.toHexString(), eventId: id("events", ref(e.event)!), challengeId: id("challenges", ref(e.challenge)!),
    firstBloodScore: row.fb, successScore: row.su, hintScore: row.hi, failScore: row.fa, status: status(e.status), ...audit(e) });
}
const dupEc = ecRows.length - ecData.length;
if (dupEc) note("event_challenges", `${dupEc} duplicate (event,challenge) rows merged into the active/latest one; their ledger rows repointed`);
// event_roles: unique (event,user)
const erByKey = new Map<string, Document>();
for (const r of erRows) {
  const ev = ref(r.event), u = U(r.user);
  if (!ev || !eventIds.has(ev) || !u) { note("event_roles", `skipped ${r._id}: ref missing`); continue; }
  const k = `${ev}:${u}`, w = erByKey.get(k);
  if (!w || (r.status === "active" && w.status !== "active")) { if (w) note("event_roles", `duplicate (${k}) ${w._id} replaced by ${r._id}`); erByKey.set(k, r); } else note("event_roles", `duplicate (${k}) ${r._id} dropped`);
}
const roleData = [...erByKey.values()].map((r) => ({ id: id("event_roles", r._id), legacyId: r._id.toHexString(), eventId: id("events", ref(r.event)!), userId: U(r.user)!, role: r.role === "contributor" ? "contributor" : "competitor", status: status(r.status), ...audit(r) }));

// ----- teams: legacy teams were reused across events; Postgres teams belong to one event -----
const teamById = new Map(teamRows.map((t) => [t._id.toHexString(), t]));
const pairs = new Map<string, { team: string; event: string }>(); // "team:event"
const addPair = (team?: string, event?: string) => { if (team && event && teamById.has(team) && eventIds.has(event)) pairs.set(`${team}:${event}`, { team, event }); };
for (const t of teamRows) addPair(t._id.toHexString(), ref(t.event));
for (const c of compRows) addPair(ref(c.team), ref(c.event));
const txPairUsers = new Map<string, Map<string, number>>(); // pair -> user -> count
for (const t of txRows) {
  const team = ref(t.team), ev = ref(t.event);
  if (!team) continue;
  addPair(team, ev);
  const k = `${team}:${ev}`;
  const m = txPairUsers.get(k) ?? txPairUsers.set(k, new Map()).get(k)!;
  const u = ref(t.user)!;
  m.set(u, (m.get(u) ?? 0) + 1);
}
const teamKey = (team: string, event: string) => id("teams", `${team}:${event}`);
const teamData: Array<Record<string, unknown>> = [];
const teamPicUsed = new Map<string, string>();
for (const p of pairs.values()) {
  const t = teamById.get(p.team)!;
  const tid = teamKey(p.team, p.event);
  const pic = useFile("fs", fsFiles, t.picture, "teams", id("teams", p.team));
  teamData.push({ id: tid, legacyId: p.team === ref(t.event) ? p.team : null, eventId: id("events", p.event), name: str(t.name, 255), organizationName: str(t.organization), pictureKey: pic?.key ?? null, status: status(t.status), ...audit(t) });
  void teamPicUsed;
}
for (const t of teamRows) if (![...pairs.values()].some((p) => p.team === t._id.toHexString())) note("teams", `team "${t.name}" (${t._id}) has no event, no competitor row and no submissions: not migrated`);
const clonedTeams = new Set<string>();
const perTeamEvents = new Map<string, number>();
for (const p of pairs.values()) perTeamEvents.set(p.team, (perTeamEvents.get(p.team) ?? 0) + 1);
for (const [t, n] of perTeamEvents) if (n > 1) clonedTeams.add(t);
if (clonedTeams.size) note("teams", `${clonedTeams.size} legacy teams were used in several events: one team row per (team,event) was created (legacy_id kept only where team.event matched)`);
// members: unique (event,user) -> pick the team where the user actually submitted most, else first membership
const memberData: Array<Record<string, unknown>> = [];
const claim = new Map<string, { team: string; score: number }>(); // "event:user"
for (const p of pairs.values()) {
  const t = teamById.get(p.team)!;
  const users = new Set<string>((Array.isArray(t.members) ? t.members : []).map(ref).filter((x): x is string => !!x));
  const sub = txPairUsers.get(`${p.team}:${p.event}`);
  if (sub) for (const u of sub.keys()) users.add(u);
  for (const u of users) {
    if (!userIds.has(u)) { note("team_members", `member ${u} of team ${p.team} missing`); continue; }
    const score = (sub?.get(u) ?? 0) * 1000 + (t.event && ref(t.event) === p.event ? 1 : 0);
    const k = `${p.event}:${u}`, prev = claim.get(k);
    if (!prev || score > prev.score) { if (prev) note("team_members", `user ${u} in several teams of event ${p.event}: kept ${p.team}, dropped ${prev.team}`); claim.set(k, { team: p.team, score }); }
    else note("team_members", `user ${u} in several teams of event ${p.event}: kept ${prev.team}, dropped ${p.team}`);
  }
}
for (const [k, c] of claim) { const [event, user] = k.split(":") as [string, string]; memberData.push({ teamId: teamKey(c.team, event), eventId: id("events", event), userId: id("users", user), joinedAt: ts0(teamById.get(c.team)!, "created_date") }); }
const competitorData: Array<Record<string, unknown>> = [];
for (const c of compRows) {
  const ev = ref(c.event), team = ref(c.team);
  if (!ev || !eventIds.has(ev)) { note("event_competitors", `skipped ${c._id}: event missing`); continue; }
  competitorData.push({ id: id("event_competitors", c._id), legacyId: c._id.toHexString(), eventId: id("events", ev), teamId: team && pairs.has(`${team}:${ev}`) ? teamKey(team, ev) : null, teamName: str(c.team_name), status: status(c.status), ...audit(c) });
}

// ----- ledger -----
type Tx = Record<string, unknown>;
const txData: Tx[] = [];
const quarantined: Array<{ id: string; event: string; score: number; reason: string }> = [];
const fb = new Set<string>(), solved = new Set<string>(), hinted = new Set<string>();
for (const t of txRows) {
  const ev = ref(t.event), ecOld = ref(t.event_challenge), u = ref(t.user);
  const ec = ecOld ? ecMap.get(ecOld) : undefined;
  const q = (reason: string) => (quarantined.push({ id: t._id.toHexString(), event: ev ?? "?", score: Number(t.score) || 0, reason }), null);
  if (!ev || !eventIds.has(ev) || !ec || !u || !userIds.has(u)) { q("ref missing"); continue; }
  const team = ref(t.team);
  const teamId = team && pairs.has(`${team}:${ev}`) ? teamKey(team, ev) : null;
  const subject = teamId ?? id("users", u);
  let st = ["first_blood", "success", "fail", "hint"].includes(t.status) ? t.status : "fail";
  const type = t.type === "hint" ? "hint" : "answer";
  if (type === "hint") st = "hint";
  const k = `${ec}:${subject}`;
  if (type === "hint") { if (hinted.has(k)) { q("duplicate hint (same event challenge and team/user)"); continue; } hinted.add(k); }
  else if (st === "first_blood" || st === "success") {
    if (solved.has(k)) { q("duplicate solve (same event challenge and team/user)"); continue; }
    solved.add(k);
    if (st === "first_blood") { if (fb.has(ec)) st = "success"; else fb.add(ec); }
  }
  txData.push({ id: id("transactions", t._id), legacyId: t._id.toHexString(), type, status: st, score: Number(t.score) || 0, eventId: id("events", ev), eventChallengeId: id("event_challenges", ec),
    answer: type === "hint" ? "" : str(t.answer), teamId, userId: id("users", u), createdAt: ts0(t, "created_date") });
}
report.quarantinedLedger = { count: quarantined.length, scoreByEvent: Object.fromEntries([...new Set(quarantined.map((x) => x.event))].map((e) => [e, quarantined.filter((x) => x.event === e).reduce((a, x) => a + x.score, 0)])), rows: quarantined };

// ----- level config -----
const cfg = cfgRows[0];
const levelTable = cfg ? Object.fromEntries(Object.entries((cfg.level_exp_table as Record<string, unknown>) ?? {}).map(([k, v]) => [String(parseInt(k)), Number(v)])) : null;

// ---------- load ----------
const chunk = <T,>(a: T[], n = 2000) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, (i + 1) * n));
console.log("planned:", Object.entries({ users: userData.length, accounts: accountData.length, orgs: orgData.length, categories: categoryData.length, challenges: challengeData.length, resources: resourceData.length, media: mediaData.length,
  courseTypes: courseTypeData.length, courses: courseData.length, contents: contentData.length, enrollments: enrollmentData.length, courseTx: courseTxData.length, events: eventData.length, eventChallenges: ecData.length,
  roles: roleData.length, teams: teamData.length, members: memberData.length, competitors: competitorData.length, ledger: txData.length, quarantinedLedger: quarantined.length, files: wanted.size }).map(([k, v]) => `${k}=${v}`).join(" "));

let filesFailed = 0;
if (!SKIP_FILES) filesFailed = await copyFiles(db);
if (filesFailed) throw new Error(`${filesFailed} file copies failed; aborting before touching Postgres`);

class Rollback extends Error {}
try {
  await prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`TRUNCATE users, organizations, categories, challenges, challenge_resources, media, course_types, courses, course_contents, enrollments, course_transactions, events, event_challenges, event_roles, event_competitors, teams, team_members, score_transactions, score_transaction_corrections, level_configs, sessions, accounts, verifications CASCADE`);
    const ins = async (name: string, model: { createMany(a: { data: never[] }): Promise<{ count: number }> }, rows: unknown[]) => {
      let n = 0;
      for (const c of chunk(rows)) n += (await model.createMany({ data: c as never[] })).count;
      cnt(name, rows.length, n);
      if (n !== rows.length) throw new Error(`${name}: wrote ${n} of ${rows.length}`);
    };
    await ins("organizations", tx.organization as never, orgData.map(({ _cb, _ub, ...r }) => r));
    await ins("users", tx.user as never, userData);
    await ins("accounts", tx.account as never, accountData);
    for (const o of orgData) if (o._cb || o._ub) await tx.organization.update({ where: { id: o.id }, data: { createdById: o._cb, updatedById: o._ub } });
    await ins("categories", tx.category as never, categoryData);
    await ins("challenges", tx.challenge as never, challengeData);
    await ins("challenge_resources", tx.challengeResource as never, resourceData);
    await ins("media", tx.media as never, mediaData);
    await ins("course_types", tx.courseType as never, courseTypeData);
    await ins("courses", tx.course as never, courseData);
    await ins("course_contents", tx.courseContent as never, contentData);
    await ins("enrollments", tx.enrollment as never, enrollmentData);
    await ins("course_transactions", tx.courseTransaction as never, courseTxData);
    await ins("events", tx.event as never, eventData);
    await ins("event_challenges", tx.eventChallenge as never, ecData);
    await ins("event_roles", tx.eventRole as never, roleData);
    await ins("teams", tx.team as never, teamData);
    await ins("team_members", tx.teamMember as never, memberData);
    await ins("event_competitors", tx.eventCompetitor as never, competitorData);
    await ins("score_transactions", tx.scoreTransaction as never, txData);
    if (levelTable) await tx.levelConfig.create({ data: { key: "level_config", levelExpTable: levelTable, legacyId: cfg!._id.toHexString() } });

    // ---------- verify (inside the transaction: a mismatch rolls everything back) ----------
    const bad: string[] = [];
    const eq = (what: string, a: unknown, b: unknown) => { if (a !== b) bad.push(`${what}: mongo ${a} != postgres ${b}`); };
    eq("users", uRows.length, await tx.user.count());
    eq("events", evRows.length, await tx.event.count());
    eq("challenges", chRows.length, await tx.challenge.count());
    eq("categories", catRows.length, await tx.category.count());
    eq("organizations", orgRows.length, await tx.organization.count());
    // ledger: per-event sum(score) (raw Mongo) == postgres sum + quarantined sum
    const mongoSums = new Map<string, number>();
    for (const t of txRows) { const e = ref(t.event)!; mongoSums.set(e, (mongoSums.get(e) ?? 0) + (Number(t.score) || 0)); }
    const pg = await tx.$queryRawUnsafe<{ legacy_id: string; total: bigint; n: bigint }[]>(`SELECT e.legacy_id, COALESCE(SUM(s.score),0) total, COUNT(s.id) n FROM events e LEFT JOIN score_transactions s ON s.event_id = e.id GROUP BY e.legacy_id`);
    let nTx = 0;
    for (const r of pg) {
      nTx += Number(r.n);
      const quar = quarantined.filter((x) => x.event === r.legacy_id).reduce((a, x) => a + x.score, 0);
      eq(`score total event ${r.legacy_id}`, mongoSums.get(r.legacy_id) ?? 0, Number(r.total) + quar);
    }
    eq("ledger rows", txRows.length, nTx + quarantined.length);
    // course EXP per user (success rows), legacy formula
    const expMongo = new Map<string, number>(); const contentExp = new Map(ccRows.map((c) => [c._id.toHexString(), Number(c.exp_ ?? 0) || 0]));
    const seen = new Set<string>();
    for (const t of tcRows.filter((x) => x.result !== "failed")) { const u = ref(t.created_by)!, c = ref(t.course_content)!; if (!contentIds.has(c) || !userIds.has(u)) continue; const k = `${u}:${c}`; if (seen.has(k)) continue; seen.add(k); expMongo.set(u, (expMongo.get(u) ?? 0) + (contentExp.get(c) ?? 0)); }
    const expPg = await tx.$queryRawUnsafe<{ legacy_id: string; exp: bigint }[]>(`SELECT u.legacy_id, COALESCE(SUM(c.exp),0) exp FROM course_transactions t JOIN course_contents c ON c.id = t.content_id JOIN users u ON u.id = t.user_id WHERE t.result = 'success' GROUP BY u.legacy_id`);
    for (const r of expPg) eq(`course exp user ${r.legacy_id}`, expMongo.get(r.legacy_id) ?? 0, Number(r.exp));
    eq("course exp users", expMongo.size, expPg.length);
    if (bad.length) { report.verifyFailures = bad; throw new Error(`verification failed:\n${bad.slice(0, 20).join("\n")}`); }
    report.verify = "ok";
    if (DRY) throw new Rollback();
  }, { timeout: 15 * 60_000, maxWait: 60_000 });
} catch (e) {
  if (!(e instanceof Rollback)) { report.error = String(e); report.notes = notes; report.counts = counts; writeFileSync("migration-report.json", JSON.stringify(report, null, 2)); console.error(e); process.exit(1); }
  console.log("dry run: rolled back");
}
report.counts = counts; report.notes = notes; report.finishedAt = new Date().toISOString();
writeFileSync("migration-report.json", JSON.stringify(report, null, 2));
console.log(Object.entries(notes).map(([k, v]) => `${k}: ${v.length}`).join("\n"));
console.log(`done${DRY ? " (dry run)" : ""}. report: migration-report.json`);
await mongo.close();
await prisma.$disconnect();
