import { prisma } from "@coe-ctf/db";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { app } from "../../app";

// Integration: needs the migrated + seeded Postgres and MinIO. Unique names so reruns are safe.
const tag = `t${Date.now()}`;
const url = (p: string) => `http://localhost/api${p}`;
const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const origin = process.env.APP_URL!;

let admin = "";
let learner = "";
let adminId = "";

async function call(method: string, path: string, opts: { cookie?: string; json?: unknown; form?: Record<string, string | Blob> } = {}) {
  let body: BodyInit | undefined;
  const headers: Record<string, string> = { cookie: opts.cookie ?? "", origin };
  if (opts.json !== undefined) {
    body = JSON.stringify(opts.json);
    headers["content-type"] = "application/json";
  } else if (opts.form) {
    const fd = new FormData();
    for (const [k, v] of Object.entries(opts.form)) fd.append(k, v);
    body = fd;
  }
  const res = await app.handle(new Request(url(path), { method, headers, body }));
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null, res };
}

const png = (extra = 0) =>
  new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...new Array(16 + extra).fill(0)])], "cover.png", { type: "image/png" });

let typeId = "";
let otherTypeId = "";
let freeChallengeId = "";
let liveChallengeId = "";
let endedChallengeId = "";

beforeAll(async () => {
  const signIn = await app.handle(
    new Request(url("/auth/sign-in/username"), {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ username: "admin", password: process.env.SEED_ADMIN_PASSWORD ?? "admin12345" }),
    }),
  );
  admin = cookieOf(signIn);
  adminId = (await call("GET", "/me", { cookie: admin })).body.id;
  const signUp = await app.handle(
    new Request(url("/auth/sign-up/email"), {
      method: "POST",
      headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ email: `${tag}@test.local`, password: "password123", name: tag, username: tag, firstName: "ทดสอบ", lastName: "ระบบ" }),
    }),
  );
  learner = cookieOf(signUp);

  typeId = (await call("POST", "/admin/courses/types", { cookie: admin, json: { name: `Web ${tag}` } })).body.id;
  otherTypeId = (await call("POST", "/admin/courses/types", { cookie: admin, json: { name: `Pwn ${tag}` } })).body.id;

  const ch = (name: string) => prisma.challenge.create({ data: { name: `${name} ${tag}`, answer: "abc" } });
  const ev = (name: string, endedAt: Date) =>
    prisma.event.create({
      data: {
        code: `${name}${tag}`, name, flagPrefix: "CoECTF", startedAt: new Date(Date.now() - 864e5), endedAt,
        registerStartedAt: new Date(), registerEndedAt: new Date(), publishStartedAt: new Date(), publishEndedAt: endedAt,
      },
    });
  const [free, live, ended] = await Promise.all([ch("free"), ch("live"), ch("ended")]);
  freeChallengeId = free.id;
  liveChallengeId = live.id;
  endedChallengeId = ended.id;
  const [liveEv, endedEv] = await Promise.all([ev("live", new Date(Date.now() + 864e5)), ev("ended", new Date(Date.now() - 3600e3))]);
  await prisma.eventChallenge.createMany({
    data: [
      { eventId: liveEv.id, challengeId: live.id, firstBloodScore: 1, successScore: 1, hintScore: 0, failScore: 0 },
      { eventId: endedEv.id, challengeId: ended.id, firstBloodScore: 1, successScore: 1, hintScore: 0, failScore: 0 },
    ],
  });
});

const courseForm = (extra: Record<string, string | Blob> = {}) => ({
  name: `คอร์ส ${tag}`, description: "เรียน SQL injection", level: "beginner", ownerId: adminId, typeId, ...extra,
});

async function newCourse(extra: Record<string, string | Blob> = {}) {
  const r = await call("POST", "/admin/courses", { cookie: admin, form: courseForm(extra) });
  expect(r.status).toBe(200);
  return r.body.id as string;
}
const section = (header: string, exp = "10") => ({ type: "section", header, exp, content: "<p>x</p>" });
async function addSection(courseId: string, header: string) {
  const r = await call("POST", `/admin/courses/${courseId}/contents`, { cookie: admin, form: section(header) });
  expect(r.status).toBe(200);
  return r.body.id as string;
}
const detail = async (id: string) => (await call("GET", `/admin/courses/${id}`, { cookie: admin })).body;
const order = async (id: string) => (await detail(id)).contents.map((c: { header: string; position: number }) => `${c.position}:${c.header}`);

describe("T36 every admin course route refuses non-admins", () => {
  const zero = "00000000-0000-4000-8000-000000000000";
  const routes: Array<[string, string, Record<string, unknown>?]> = [
    ["GET", "/admin/courses"],
    ["GET", "/admin/courses/options"],
    // valid bodies: Elysia validates the body before the role check runs
    ["POST", "/admin/courses", { form: { name: "x", description: "x", level: "x", ownerId: zero, typeId: zero } }],
    ["GET", "/admin/courses/types"],
    ["POST", "/admin/courses/types", { json: { name: "x" } }],
    ["GET", "/admin/courses/level-config"],
    ["PUT", "/admin/courses/level-config", { json: { thresholds: [1] } }],
    ["POST", "/admin/courses/00000000-0000-4000-8000-000000000000/contents", { form: { type: "question", header: "x", exp: "1" } }],
    ["PUT", "/admin/courses/00000000-0000-4000-8000-000000000000/contents/order", { json: { ids: [] } }],
    ["DELETE", "/admin/courses/00000000-0000-4000-8000-000000000000/contents/00000000-0000-4000-8000-000000000001"],
  ];
  for (const [method, path, opts] of routes) {
    test(`${method} ${path}`, async () => {
      expect((await call(method, path, { ...opts })).status).toBe(401);
      expect((await call(method, path, { ...opts, cookie: learner })).status).toBe(403);
    });
  }
  test("course image needs sign-in", async () => {
    expect((await call("GET", "/course-media/00000000-0000-4000-8000-000000000000")).status).toBe(401);
  });
});

describe("courses CRUD", () => {
  test("create with cover, edit without a new file keeps the cover (T43), deactivate", async () => {
    const id = await newCourse({ cover: png() });
    const before = await detail(id);
    expect(before.coverUrl).toStartWith("/api/course-media/");

    const r = await call("PUT", `/admin/courses/${id}`, { cookie: admin, form: courseForm({ name: `แก้ ${tag}`, typeId: otherTypeId }) });
    expect(r.status).toBe(200);
    const after = await detail(id);
    expect(after.coverUrl).toBe(before.coverUrl);
    expect(after.name).toBe(`แก้ ${tag}`);
    expect(after.typeName).toBe(`Pwn ${tag}`);

    const img = await app.handle(new Request(url(after.coverUrl.replace("/api", "")), { headers: { cookie: learner } }));
    expect(img.status).toBe(302);

    expect((await call("PUT", `/admin/courses/${id}`, { cookie: admin, form: courseForm({ status: "deleted" }) })).body.status).toBe("deleted");
    const list = (await call("GET", `/admin/courses?q=${tag}`, { cookie: admin })).body as Array<{ id: string }>;
    expect(list.some((c) => c.id === id)).toBe(false);
    const all = (await call("GET", `/admin/courses?q=${tag}&status=all`, { cookie: admin })).body as Array<{ id: string }>;
    expect(all.some((c) => c.id === id)).toBe(true);
  });

  test("image uploads are checked by content and size", async () => {
    const fake = new File(["<svg onload=alert(1)>"], "x.png", { type: "image/png" });
    const bad = await call("POST", "/admin/courses", { cookie: admin, form: courseForm({ cover: fake }) });
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe("IMAGE_TYPE");
    const big = await call("POST", "/admin/courses", { cookie: admin, form: courseForm({ cover: png(5 * 1024 * 1024) }) });
    expect(big.body.error.code).toBe("IMAGE_TOO_LARGE");
  });

  test("owner must be an admin; unknown course is 404", async () => {
    const learnerId = (await call("GET", "/me", { cookie: learner })).body.id;
    expect((await call("POST", "/admin/courses", { cookie: admin, form: courseForm({ ownerId: learnerId }) })).body.error.code).toBe("OWNER_INVALID");
    expect((await call("GET", "/admin/courses/00000000-0000-4000-8000-000000000000", { cookie: admin })).status).toBe(404);
  });
});

describe("course types", () => {
  test("T41 duplicate name rejected (case-insensitive), unchanged rename saves", async () => {
    const dup = await call("POST", "/admin/courses/types", { cookie: admin, json: { name: `web ${tag}` } });
    expect(dup.status).toBe(409);
    expect(dup.body.error.message).toContain("มีประเภทคอร์สชื่อ");
    expect((await call("PUT", `/admin/courses/types/${typeId}`, { cookie: admin, json: { name: `Web ${tag}` } })).status).toBe(200);
  });
  test("T42 toggle deactivates then reactivates", async () => {
    expect((await call("POST", `/admin/courses/types/${otherTypeId}/toggle`, { cookie: admin })).body.status).toBe("deleted");
    expect((await call("POST", `/admin/courses/types/${otherTypeId}/toggle`, { cookie: admin })).body.status).toBe("active");
  });
});

describe("content editor", () => {
  test("T37 append, T39 reorder, T38 delete renumbers, positions stay 1..n", async () => {
    const id = await newCourse();
    const a = await addSection(id, "A");
    const b = await addSection(id, "B");
    const c = await addSection(id, "C");
    expect(await order(id)).toEqual(["1:A", "2:B", "3:C"]);

    // move B up
    expect((await call("PUT", `/admin/courses/${id}/contents/order`, { cookie: admin, json: { ids: [b, a, c] } })).status).toBe(200);
    expect(await order(id)).toEqual(["1:B", "2:A", "3:C"]);

    // stale or partial lists are refused and change nothing
    for (const ids of [[a, b], [a, a, c], [a, b, c, crypto.randomUUID()]]) {
      expect((await call("PUT", `/admin/courses/${id}/contents/order`, { cookie: admin, json: { ids } })).status).toBe(409);
    }
    expect(await order(id)).toEqual(["1:B", "2:A", "3:C"]);

    expect((await call("DELETE", `/admin/courses/${id}/contents/${a}`, { cookie: admin })).status).toBe(200);
    expect(await order(id)).toEqual(["1:B", "2:C"]);
    expect((await prisma.courseContent.findUnique({ where: { id: a } }))?.status).toBe("deleted");
    expect((await call("DELETE", `/admin/courses/${id}/contents/${a}`, { cookie: admin })).status).toBe(404);
  });

  test("concurrent reorders and appends keep positions unique and contiguous", async () => {
    const id = await newCourse();
    const ids = [await addSection(id, "1"), await addSection(id, "2"), await addSection(id, "3")];
    await Promise.all([
      call("PUT", `/admin/courses/${id}/contents/order`, { cookie: admin, json: { ids: [...ids].reverse() } }),
      call("POST", `/admin/courses/${id}/contents`, { cookie: admin, form: section("4") }),
      call("POST", `/admin/courses/${id}/contents`, { cookie: admin, form: section("5") }),
      call("DELETE", `/admin/courses/${id}/contents/${ids[1]}`, { cookie: admin }),
    ]);
    const positions = (await detail(id)).contents.map((c: { position: number }) => c.position);
    expect(positions).toEqual([1, 2, 3, 4]);
  });

  test("legacy gaps are repaired on the next append", async () => {
    const id = await newCourse();
    await prisma.courseContent.createMany({
      data: [
        { courseId: id, type: "section", position: 3, header: "x", exp: 1 },
        { courseId: id, type: "section", position: 7, header: "y", exp: 1 },
      ],
    });
    await addSection(id, "z");
    expect((await detail(id)).contents.map((c: { position: number }) => c.position)).toEqual([1, 2, 3]);
  });

  test("duplicate active positions are rejected by the database (course_contents_position_uq)", async () => {
    const id = await newCourse();
    const err = await prisma.courseContent
      .createMany({
        data: [
          { courseId: id, type: "section", position: 1, header: "x", exp: 1 },
          { courseId: id, type: "section", position: 1, header: "y", exp: 1 },
        ],
      })
      .then(() => null, (e: unknown) => e);
    expect(String(err)).toContain("course_contents_position_uq");
  });

  test("T40 exp 0 or empty header fails validation", async () => {
    const id = await newCourse();
    expect((await call("POST", `/admin/courses/${id}/contents`, { cookie: admin, form: section("x", "0") })).status).toBe(422);
    expect((await call("POST", `/admin/courses/${id}/contents`, { cookie: admin, form: section("  ") })).status).toBe(422);
  });

  test("section HTML is sanitized on save; edit without new header image keeps it", async () => {
    const id = await newCourse();
    const r = await call("POST", `/admin/courses/${id}/contents`, {
      cookie: admin,
      form: { ...section("S"), content: `<h2>ok</h2><img src=x onerror=alert(1)><script>alert(1)</script>`, image: png() },
    });
    const cid = r.body.id;
    let s = (await detail(id)).contents[0];
    expect(s.content).toBe(`<h2>ok</h2><img src="x" />`); // handler and script gone; a relative src is allowed
    const imageUrl = s.headerImageUrl;
    expect(imageUrl).toStartWith("/api/course-media/");
    await call("PUT", `/admin/courses/${id}/contents/${cid}`, { cookie: admin, form: { header: "S2", exp: "5", content: `<p onclick="x">y</p>` } });
    s = (await detail(id)).contents[0];
    expect([s.header, s.exp, s.content, s.headerImageUrl]).toEqual(["S2", 5, "<p>y</p>", imageUrl]);
  });

  test("content of another course is 404", async () => {
    const a = await newCourse();
    const b = await newCourse();
    const cid = await addSection(a, "A");
    expect((await call("PUT", `/admin/courses/${b}/contents/${cid}`, { cookie: admin, form: { header: "h", exp: "1" } })).status).toBe(404);
    expect((await call("DELETE", `/admin/courses/${b}/contents/${cid}`, { cookie: admin })).status).toBe(404);
  });

  test("T44 questions link only to challenges outside live events", async () => {
    const id = await newCourse();
    const q = (challengeId: string) =>
      call("POST", `/admin/courses/${id}/contents`, { cookie: admin, form: { type: "question", header: "Q", exp: "20", challengeId } });
    const live = await q(liveChallengeId);
    expect(live.status).toBe(422);
    expect(live.body.error.code).toBe("CHALLENGE_NOT_LINKABLE");
    expect((await q(freeChallengeId)).status).toBe(200);
    expect((await q(endedChallengeId)).status).toBe(200);
    const missing = await call("POST", `/admin/courses/${id}/contents`, { cookie: admin, form: { type: "question", header: "Q", exp: "20" } });
    expect(missing.body.error.code).toBe("CHALLENGE_REQUIRED");

    const contents = (await detail(id)).contents;
    expect(contents.map((c: { challenge: { id: string } }) => c.challenge.id)).toEqual([freeChallengeId, endedChallengeId]);

    const opts = (await call("GET", "/admin/courses/options", { cookie: admin })).body.challenges.map((c: { id: string }) => c.id);
    expect(opts).toContain(freeChallengeId);
    expect(opts).toContain(endedChallengeId);
    expect(opts).not.toContain(liveChallengeId);
  });
});

describe("level config", () => {
  let original: number[] = [];
  beforeAll(async () => {
    original = (await call("GET", "/admin/courses/level-config", { cookie: admin })).body.thresholds;
  });
  afterAll(async () => {
    await call("PUT", "/admin/courses/level-config", { cookie: admin, json: { thresholds: original } });
  });
  test("thresholds must strictly increase", async () => {
    const bad = await call("PUT", "/admin/courses/level-config", { cookie: admin, json: { thresholds: [100, 100, 300] } });
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe("LEVELS_NOT_INCREASING");
    const ok = await call("PUT", "/admin/courses/level-config", { cookie: admin, json: { thresholds: [100, 250, 600] } });
    expect(ok.body.thresholds).toEqual([100, 250, 600]);
    const row = await prisma.levelConfig.findUnique({ where: { key: "level_config" } });
    expect(row?.levelExpTable).toEqual({ "1": 100, "2": 250, "3": 600 });
  });
});
