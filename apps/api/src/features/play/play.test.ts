import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { prisma } from "@coe-ctf/db";
import { app } from "../../app";
import { env } from "../../env";
import { isCorrectAnswer } from "../../lib/answers";
import { rateLimited, SUBMIT_LIMIT, TEAM_SIZE_LIMIT } from "./service";

// Integration: needs the migrated + seeded Postgres from .env. Every test creates its own event/users.
const MIN = 60_000;
let seq = 0;
const tag = () => `p${Date.now().toString(36)}${(seq++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;
const origin = process.env.APP_URL!;
const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

async function call(method: string, path: string, cookie = "", body?: unknown) {
  const res = await app.handle(
    new Request(`http://localhost/api${path}`, {
      method,
      headers: { cookie, origin, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : null) as any, headers: res.headers };
}

async function signUp() {
  const t = tag();
  const res = await call("POST", "/auth/sign-up/email", "", { email: `${t}@test.local`, password: "password123", name: t, username: t });
  expect(res.status).toBe(200);
  const r = await app.handle(new Request("http://localhost/api/auth/sign-in/username", {
    method: "POST", headers: { "content-type": "application/json", origin }, body: JSON.stringify({ username: t, password: "password123" }),
  }));
  return { cookie: cookieOf(r), id: res.body.user.id as string, name: t };
}
let adminCookie = "";
async function admin() {
  if (adminCookie) return adminCookie;
  const r = await app.handle(new Request("http://localhost/api/auth/sign-in/username", {
    method: "POST", headers: { "content-type": "application/json", origin },
    body: JSON.stringify({ username: "admin", password: process.env.SEED_ADMIN_PASSWORD ?? "admin12345" }),
  }));
  return (adminCookie = cookieOf(r));
}

type Offsets = { register?: [number, number]; run?: [number, number]; publish?: [number, number] };
async function makeEvent(type: "solo" | "team" = "solo", o: Offsets = {}) {
  const now = Date.now();
  const at = (m: number) => new Date(now + m * MIN);
  const [rs, re] = o.register ?? [-60, 60];
  const [s, e] = o.run ?? [-60, 60];
  const [ps, pe] = o.publish ?? [-120, 120];
  const code = `COE${tag()}`;
  const event = await prisma.event.create({
    data: {
      code, name: `Event ${code}`, type, flagPrefix: "CoE",
      registerStartedAt: at(rs), registerEndedAt: at(re), startedAt: at(s), endedAt: at(e), publishStartedAt: at(ps), publishEndedAt: at(pe),
    },
  });
  const challenge = await prisma.challenge.create({ data: { name: `C ${code}`, answer: "h3llo", hint: "look at headers" } });
  const ec = await prisma.eventChallenge.create({
    data: { eventId: event.id, challengeId: challenge.id, firstBloodScore: 150, successScore: 100, hintScore: -20, failScore: -5 },
  });
  return { event, challenge, ec, code };
}
async function joined(ev: { event: { id: string }; code: string }) {
  const u = await signUp();
  await prisma.eventRole.create({ data: { eventId: ev.event.id, userId: u.id } });
  return u;
}
const submit = (ev: { event: { id: string }; ec: { id: string } }, cookie: string, answer: string) =>
  call("POST", `/events/${ev.event.id}/challenges/${ev.ec.id}/submit`, cookie, { answer });
const rows = (ecId: string) => prisma.scoreTransaction.findMany({ where: { eventChallengeId: ecId }, orderBy: { createdAt: "asc" } });

describe("pure rules", () => {
  test("flag check is exact, case-sensitive, trims surrounding whitespace only", () => {
    expect(isCorrectAnswer({ answer: "h3llo", answerType: "flag" }, "CoE{h3llo}", "CoE")).toBe(true);
    expect(isCorrectAnswer({ answer: "h3llo", answerType: "flag" }, "  CoE{h3llo}\n", "CoE")).toBe(true);
    expect(isCorrectAnswer({ answer: "h3llo", answerType: "flag" }, "coe{h3llo}", "CoE")).toBe(false);
    expect(isCorrectAnswer({ answer: "h3llo", answerType: "flag" }, "CoE{H3llo}", "CoE")).toBe(false);
    expect(isCorrectAnswer({ answer: "h3llo", answerType: "flag" }, "CoE{ h3llo}", "CoE")).toBe(false);
    expect(isCorrectAnswer({ answer: "42", answerType: "plaintext" }, "42", "CoE")).toBe(true); // T-22
    expect(isCorrectAnswer({ answer: "42", answerType: "plaintext" }, "CoE{42}", "CoE")).toBe(false);
  });
  test("rate limit window", () => {
    const k = tag();
    for (let i = 0; i < SUBMIT_LIMIT.max; i++) expect(rateLimited(k, 1000)).toBe(false);
    expect(rateLimited(k, 1000)).toBe(true);
    expect(rateLimited(k, 1000 + SUBMIT_LIMIT.windowMs)).toBe(false);
  });
});

describe("auth matrix", () => {
  test("signed-out calls are 401, public endpoints are open", async () => {
    const ev = await makeEvent();
    const e = ev.event.id;
    for (const [m, p] of [
      ["GET", "/events"], ["GET", `/events/${e}`], ["POST", `/events/${e}/join`], ["POST", `/events/${e}/teams`],
      ["GET", `/events/${e}/board`], ["GET", `/events/${e}/scoreboard`], ["POST", `/events/${e}/challenges/${ev.ec.id}/submit`],
      ["POST", `/events/${e}/challenges/${ev.ec.id}/hint`],
    ] as const) expect((await call(m, p, "", m === "POST" ? { code: "x", name: "x", answer: "x" } : undefined)).status).toBe(401);
    expect((await call("GET", "/public/events")).status).toBe(200);
    expect((await call("GET", `/public/events/${e}/scoreboard`)).status).toBe(200);
  });
  test("flag submit is not a GET", async () => {
    const ev = await makeEvent();
    const u = await joined(ev);
    expect((await call("GET", `/events/${ev.event.id}/challenges/${ev.ec.id}/submit?answer=CoE{h3llo}`, u.cookie)).status).toBe(404);
  });
});

describe("listing and joining", () => {
  test("T-01/T-02 published events listed; future-publish hidden except for admin", async () => {
    const pub = await makeEvent();
    const hidden = await makeEvent("solo", { publish: [10, 120] });
    const u = await signUp();
    const list = (await call("GET", "/events", u.cookie)).body as { id: string; joined: boolean }[];
    expect(list.find((e) => e.id === pub.event.id)?.joined).toBe(false);
    expect(list.some((e) => e.id === hidden.event.id)).toBe(false);
    const adminList = (await call("GET", "/events", await admin())).body as { id: string }[];
    expect(adminList.some((e) => e.id === hidden.event.id)).toBe(true);
  });
  test("T-03/T-04/T-06 join with exact code, idempotent", async () => {
    const ev = await makeEvent();
    const u = await signUp();
    const bad = await call("POST", `/events/${ev.event.id}/join`, u.cookie, { code: ev.code.toLowerCase() });
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe("CODE_MISMATCH");
    expect((await call("POST", `/events/${ev.event.id}/join`, u.cookie, { code: ev.code })).status).toBe(200);
    expect((await call("POST", `/events/${ev.event.id}/join`, u.cookie, { code: ev.code })).status).toBe(200);
    expect(await prisma.eventRole.count({ where: { eventId: ev.event.id, userId: u.id } })).toBe(1);
    const list = (await call("GET", "/events", u.cookie)).body as { id: string; joined: boolean }[];
    expect(list.find((e) => e.id === ev.event.id)?.joined).toBe(true);
  });
  test("T-05 registration closed rejects players, admin bypasses; B-02 unpublished cannot be joined", async () => {
    const ev = await makeEvent("solo", { register: [-60, -1] });
    const u = await signUp();
    const r = await call("POST", `/events/${ev.event.id}/join`, u.cookie, { code: ev.code });
    expect(r.body.error.code).toBe("REGISTRATION_CLOSED");
    expect((await call("POST", `/events/${ev.event.id}/join`, await admin(), { code: ev.code })).status).toBe(200);
    const hidden = await makeEvent("solo", { publish: [10, 120] });
    expect((await call("POST", `/events/${hidden.event.id}/join`, u.cookie, { code: hidden.code })).status).toBe(404);
  });
  test("T-07 registration end bound is inclusive (just before end still joins)", async () => {
    const ev = await makeEvent("solo", { register: [-60, 0.05] });
    const u = await signUp();
    expect((await call("POST", `/events/${ev.event.id}/join`, u.cookie, { code: ev.code })).status).toBe(200);
  });
  test("unknown event is 404, malformed id is 422", async () => {
    const u = await signUp();
    expect((await call("GET", `/events/${crypto.randomUUID()}`, u.cookie)).status).toBe(404);
    expect((await call("GET", `/events/not-a-uuid`, u.cookie)).status).toBe(422);
  });
});

describe("contributors cannot compete (owner decision)", () => {
  test("a contributor cannot join with the code, create or join a team, and is not on the scoreboard", async () => {
    const ev = await makeEvent("team", { run: [30, 90] });
    const staff = await signUp();
    await prisma.eventRole.create({ data: { eventId: ev.event.id, userId: staff.id, role: "contributor" } });
    const join = await call("POST", `/events/${ev.event.id}/join`, staff.cookie, { code: ev.code });
    expect(join.status).toBe(403);
    expect(join.body.error.code).toBe("CONTRIBUTOR_CANNOT_COMPETE");
    expect(join.body.error.message).toContain("ผู้ร่วมจัด");
    expect((await call("POST", `/events/${ev.event.id}/teams`, staff.cookie, { name: "Staff" })).body.error.code).toBe("CONTRIBUTOR_CANNOT_COMPETE");
    const p = await joined(ev);
    const team = await call("POST", `/events/${ev.event.id}/teams`, p.cookie, { name: "Players" });
    expect((await call("POST", `/events/${ev.event.id}/teams/${team.body.id}/join`, staff.cookie)).body.error.code).toBe("CONTRIBUTOR_CANNOT_COMPETE");
    expect(await prisma.eventRole.findUniqueOrThrow({ where: { eventId_userId: { eventId: ev.event.id, userId: staff.id } } })).toMatchObject({ role: "contributor" });
  });
});

describe("teams", () => {
  const preStart: Offsets = { run: [30, 90] };
  test("T-08/T-09/T-10 create, one team per event, join, full", async () => {
    const ev = await makeEvent("team", preStart);
    const [p1, p2] = [await joined(ev), await joined(ev)];
    const a = await call("POST", `/events/${ev.event.id}/teams`, p1.cookie, { name: "Alpha" });
    expect(a.status).toBe(200);
    const again = await call("POST", `/events/${ev.event.id}/teams`, p1.cookie, { name: "Alpha2" });
    expect(again.body.error.code).toBe("ALREADY_IN_TEAM");
    expect(await prisma.team.count({ where: { eventId: ev.event.id } })).toBe(1); // rolled back
    expect((await call("POST", `/events/${ev.event.id}/teams/${a.body.id}/join`, p2.cookie)).status).toBe(200);
    const b = await call("POST", `/events/${ev.event.id}/teams`, (await joined(ev)).cookie, { name: "Beta" });
    const hop = await call("POST", `/events/${ev.event.id}/teams/${b.body.id}/join`, p2.cookie);
    expect(hop.body.error.code).toBe("ALREADY_IN_TEAM");
    // fill Alpha to the limit concurrently; never more than TEAM_SIZE_LIMIT
    const extra = await Promise.all(Array.from({ length: TEAM_SIZE_LIMIT }, () => joined(ev)));
    const res = await Promise.all(extra.map((u) => call("POST", `/events/${ev.event.id}/teams/${a.body.id}/join`, u.cookie)));
    expect(res.filter((r) => r.status === 200).length).toBe(TEAM_SIZE_LIMIT - 2);
    expect(res.filter((r) => r.body?.error?.code === "TEAM_FULL").length).toBe(2);
    expect(await prisma.teamMember.count({ where: { teamId: a.body.id } })).toBe(TEAM_SIZE_LIMIT);
  });
  test("B-05 must join event before team; T-11 edit only by member; B-07 team must belong to event", async () => {
    const ev = await makeEvent("team", preStart);
    const other = await makeEvent("team", preStart);
    const stranger = await signUp();
    expect((await call("POST", `/events/${ev.event.id}/teams`, stranger.cookie, { name: "X" })).body.error.code).toBe("NOT_JOINED");
    const p1 = await joined(ev);
    const p2 = await joined(ev);
    const a = await call("POST", `/events/${ev.event.id}/teams`, p1.cookie, { name: "Alpha" });
    expect((await call("PUT", `/events/${ev.event.id}/teams/${a.body.id}`, p2.cookie, { name: "Pwned" })).status).toBe(403);
    expect((await call("PUT", `/events/${ev.event.id}/teams/${a.body.id}`, p1.cookie, { name: "Alpha Prime" })).body.name).toBe("Alpha Prime");
    const o1 = await joined(other);
    expect((await call("POST", `/events/${other.event.id}/teams/${a.body.id}/join`, o1.cookie)).status).toBe(404);
    const solo = await makeEvent("solo", preStart);
    expect((await call("POST", `/events/${solo.event.id}/teams`, (await joined(solo)).cookie, { name: "S" })).body.error.code).toBe("SOLO_EVENT");
  });
  test("T-12 last member leaving soft-deletes the team; membership locks at start", async () => {
    const ev = await makeEvent("team", preStart);
    const p1 = await joined(ev);
    const a = await call("POST", `/events/${ev.event.id}/teams`, p1.cookie, { name: "Alpha" });
    expect((await call("POST", `/events/${ev.event.id}/teams/${a.body.id}/leave`, p1.cookie)).status).toBe(200);
    expect((await prisma.team.findUniqueOrThrow({ where: { id: a.body.id } })).status).toBe("deleted");
    const running = await makeEvent("team");
    const p2 = await joined(running);
    expect((await call("POST", `/events/${running.event.id}/teams`, p2.cookie, { name: "Late" })).body.error.code).toBe("TEAM_LOCKED");
  });
});

describe("board access", () => {
  test("T-13 team event without team; T-14 not started (admin ok); T-15 not joined; T-16 ended still renders", async () => {
    const team = await makeEvent("team");
    const tp = await joined(team);
    expect((await call("GET", `/events/${team.event.id}/board`, tp.cookie)).body.error.code).toBe("NO_TEAM");
    const future = await makeEvent("solo", { run: [10, 60] });
    const fp = await joined(future);
    expect((await call("GET", `/events/${future.event.id}/board`, fp.cookie)).body.error.code).toBe("EVENT_NOT_STARTED");
    expect((await call("GET", `/events/${future.event.id}/board`, await admin())).status).toBe(200);
    const solo = await makeEvent();
    expect((await call("GET", `/events/${solo.event.id}/board`, (await signUp()).cookie)).body.error.code).toBe("NOT_JOINED");
    const ended = await makeEvent("solo", { run: [-60, -1] });
    const ep = await joined(ended);
    const b = await call("GET", `/events/${ended.event.id}/board`, ep.cookie);
    expect(b.status).toBe(200);
    expect(b.body.event.phase.ended).toBe(true);
  });
  test("T-17/T-47 soft-deleted EC is hidden and not submittable; B-11 admin opens team board without team", async () => {
    const ev = await makeEvent();
    const p = await joined(ev);
    await prisma.eventChallenge.update({ where: { id: ev.ec.id }, data: { status: "deleted" } });
    expect((await call("GET", `/events/${ev.event.id}/board`, p.cookie)).body.challenges).toHaveLength(0);
    expect((await submit(ev, p.cookie, "CoE{h3llo}")).status).toBe(404);
    const team = await makeEvent("team");
    const ab = await call("GET", `/events/${team.event.id}/board`, await admin());
    expect(ab.status).toBe(200);
    expect(ab.body.preview).toBe(true);
    expect(ab.body.team).toBeNull();
  });
  test("board never contains the answer", async () => {
    const ev = await makeEvent();
    const p = await joined(ev);
    expect(JSON.stringify((await call("GET", `/events/${ev.event.id}/board`, p.cookie)).body)).not.toContain("h3llo");
  });
});

describe("submissions (solo)", () => {
  test("T-18/T-19/T-20 first blood = success + bonus, then success, then polite refusal", async () => {
    const ev = await makeEvent();
    const [p1, p2] = [await joined(ev), await joined(ev)];
    expect((await submit(ev, p1.cookie, "CoE{h3llo}")).body).toEqual({ result: "first_blood", score: 250, preview: false });
    expect((await submit(ev, p2.cookie, " CoE{h3llo} ")).body).toEqual({ result: "success", score: 100, preview: false });
    expect((await submit(ev, p2.cookie, "CoE{h3llo}")).body.result).toBe("already_solved");
    expect((await submit(ev, p2.cookie, "wrong")).body.result).toBe("already_solved");
    const r = await rows(ev.ec.id);
    expect(r.map((x) => [x.status, x.score])).toEqual([["first_blood", 250], ["success", 100]]);
  });
  test("T-21/T-23 every wrong attempt costs fail_score; score = sum of ledger", async () => {
    const ev = await makeEvent();
    const p = await joined(ev);
    for (const a of ["coe{h3llo}", "CoE{H3llo}", "CoE {h3llo}"]) expect((await submit(ev, p.cookie, a)).body).toEqual({ result: "fail", score: -5, preview: false });
    expect((await submit(ev, p.cookie, "CoE{h3llo}")).body.result).toBe("first_blood");
    const b = await call("GET", `/events/${ev.event.id}/board`, p.cookie);
    expect(b.body.me).toEqual({ score: 250 - 15, rank: 1, of: 1 });
    expect(b.body.challenges[0].solved).toBe(true);
    expect(b.body.challenges[0].solves).toBe(1);
  });
  test("T-24 outside the window: no row", async () => {
    const ended = await makeEvent("solo", { run: [-60, -1] });
    const p = await joined(ended);
    expect((await submit(ended, p.cookie, "CoE{h3llo}")).body.error.code).toBe("EVENT_ENDED");
    const future = await makeEvent("solo", { run: [5, 60] });
    const f = await joined(future);
    expect((await submit(future, f.cookie, "CoE{h3llo}")).body.error.code).toBe("EVENT_NOT_STARTED");
    expect((await rows(ended.ec.id)).length + (await rows(future.ec.id)).length).toBe(0);
  });
  test("T-25/T-26 not joined, or EC from another event: rejected", async () => {
    const ev = await makeEvent();
    const other = await makeEvent();
    expect((await submit(ev, (await signUp()).cookie, "CoE{h3llo}")).body.error.code).toBe("NOT_JOINED");
    const p = await joined(ev);
    const cross = await call("POST", `/events/${ev.event.id}/challenges/${other.ec.id}/submit`, p.cookie, { answer: "CoE{h3llo}" });
    expect(cross.status).toBe(404);
    expect(await rows(other.ec.id)).toHaveLength(0);
  });
  test("T-28 score snapshot; admin submit is preview only (no ledger row, no first blood stolen)", async () => {
    const ev = await makeEvent();
    expect((await submit(ev, await admin(), "CoE{h3llo}")).body).toEqual({ result: "success", score: 0, preview: true });
    const p = await joined(ev);
    expect((await submit(ev, p.cookie, "CoE{h3llo}")).body.result).toBe("first_blood");
    await prisma.eventChallenge.update({ where: { id: ev.ec.id }, data: { successScore: 200 } });
    expect((await rows(ev.ec.id)).map((r) => r.score)).toEqual([250]);
  });
  test("B-17 rate limit per user per challenge", async () => {
    const ev = await makeEvent();
    const p = await joined(ev);
    for (let i = 0; i < SUBMIT_LIMIT.max; i++) expect((await submit(ev, p.cookie, `w${i}`)).status).toBe(200);
    const r = await submit(ev, p.cookie, "CoE{h3llo}");
    expect(r.status).toBe(429);
    expect(r.body.error.code).toBe("RATE_LIMITED");
  });
});

describe("concurrency (T-27, B-14)", () => {
  test("parallel correct submissions: exactly one first blood, one solve per solver", async () => {
    const ev = await makeEvent();
    const users = await Promise.all(Array.from({ length: 8 }, () => joined(ev)));
    // every user fires 3 identical correct submissions at once (24 in flight)
    const res = await Promise.all(users.flatMap((u) => [1, 2, 3].map(() => submit(ev, u.cookie, "CoE{h3llo}"))));
    const results = res.map((r) => r.body.result);
    expect(results.filter((r) => r === "first_blood")).toHaveLength(1);
    expect(results.filter((r) => r === "success")).toHaveLength(7);
    expect(results.filter((r) => r === "already_solved")).toHaveLength(16);
    const r = await rows(ev.ec.id);
    expect(r.filter((x) => x.status === "first_blood")).toHaveLength(1);
    expect(r.filter((x) => x.status === "success")).toHaveLength(7);
    expect(new Set(r.map((x) => x.userId)).size).toBe(8);
  });
  test("a team never scores a challenge twice; wrong answers racing a solve are not penalised after it", async () => {
    const ev = await makeEvent("team", { register: [-60, 60], run: [30, 90] });
    const members = await Promise.all(Array.from({ length: 4 }, () => joined(ev)));
    const t = await call("POST", `/events/${ev.event.id}/teams`, members[0]!.cookie, { name: "Race" });
    for (const m of members.slice(1)) await call("POST", `/events/${ev.event.id}/teams/${t.body.id}/join`, m.cookie);
    const rival = await joined(ev);
    const r2 = await call("POST", `/events/${ev.event.id}/teams`, rival.cookie, { name: "Rival" });
    await prisma.event.update({ where: { id: ev.event.id }, data: { startedAt: new Date(Date.now() - MIN) } });
    const res = await Promise.all([
      ...members.flatMap((m) => [submit(ev, m.cookie, "CoE{h3llo}"), submit(ev, m.cookie, "CoE{h3llo}")]),
      submit(ev, rival.cookie, "CoE{h3llo}"),
    ]);
    expect(res.every((r) => r.status === 200)).toBe(true);
    const r = await rows(ev.ec.id);
    const solves = r.filter((x) => x.status !== "fail");
    expect(solves.filter((x) => x.teamId === t.body.id)).toHaveLength(1);
    expect(solves.filter((x) => x.teamId === r2.body.id)).toHaveLength(1);
    expect(solves.filter((x) => x.status === "first_blood")).toHaveLength(1);
    // after the solve every member is refused politely, nothing written
    const before = r.length;
    expect((await submit(ev, members[3]!.cookie, "nope")).body.result).toBe("already_solved");
    expect(await rows(ev.ec.id)).toHaveLength(before);
  });
});

describe("team event scoring", () => {
  async function teamEvent() {
    const ev = await makeEvent("team", { register: [-60, 60], run: [30, 90] });
    const [p1, p2, b1] = [await joined(ev), await joined(ev), await joined(ev)];
    const alpha = (await call("POST", `/events/${ev.event.id}/teams`, p1.cookie, { name: "Alpha" })).body.id as string;
    await call("POST", `/events/${ev.event.id}/teams/${alpha}/join`, p2.cookie);
    const beta = (await call("POST", `/events/${ev.event.id}/teams`, b1.cookie, { name: "Beta" })).body.id as string;
    await prisma.event.update({ where: { id: ev.event.id }, data: { startedAt: new Date(Date.now() - MIN) } });
    return { ev, p1, p2, b1, alpha, beta };
  }
  test("T-29/T-30/T-33/T-40 team solve shared, hint shared without charge, header = scoreboard", async () => {
    const { ev, p1, p2, b1, alpha, beta } = await teamEvent();
    const h = await call("POST", `/events/${ev.event.id}/challenges/${ev.ec.id}/hint`, p1.cookie);
    expect(h.body).toEqual({ hint: "look at headers", charged: -20 });
    const b2 = await call("GET", `/events/${ev.event.id}/board`, p2.cookie);
    expect(b2.body.challenges[0].hint).toBe("look at headers");
    expect((await call("POST", `/events/${ev.event.id}/challenges/${ev.ec.id}/hint`, p2.cookie)).body.charged).toBe(0);
    expect((await call("GET", `/events/${ev.event.id}/board`, b1.cookie)).body.challenges[0].hint).toBeNull();
    expect((await submit(ev, p1.cookie, "CoE{h3llo}")).body.result).toBe("first_blood");
    expect((await submit(ev, p2.cookie, "CoE{h3llo}")).body.result).toBe("already_solved");
    expect((await submit(ev, b1.cookie, "CoE{h3llo}")).body).toEqual({ result: "success", score: 100, preview: false });
    const r = await rows(ev.ec.id);
    expect(r.find((x) => x.status === "first_blood")).toMatchObject({ teamId: alpha, userId: p1.id });
    expect(r.find((x) => x.type === "hint")).toMatchObject({ teamId: alpha, userId: p1.id, score: -20, answer: "" });
    const board = (await call("GET", `/events/${ev.event.id}/board`, p2.cookie)).body;
    const sb = (await call("GET", `/events/${ev.event.id}/scoreboard`, p2.cookie)).body;
    expect(board.team).toEqual({ name: "Alpha", score: 230, rank: 1, of: 2 });
    expect(sb.teams.map((t: { id: string; score: number }) => [t.id, t.score])).toEqual([[alpha, 230], [beta, 100]]);
    expect(sb.individuals.find((i: { id: string }) => i.id === p1.id).score).toBe(230);
    expect(sb.individuals.find((i: { id: string }) => i.id === p2.id).score).toBe(0);
  });
  test("T-37 a deleted team and its members leave the scoreboard", async () => {
    const { ev, p1, b1, alpha } = await teamEvent();
    await submit(ev, p1.cookie, "CoE{h3llo}");
    await prisma.team.update({ where: { id: alpha }, data: { status: "deleted" } });
    const sb = (await call("GET", `/events/${ev.event.id}/scoreboard`, b1.cookie)).body;
    expect(sb.teams.some((t: { id: string }) => t.id === alpha)).toBe(false);
    expect(sb.individuals.some((i: { id: string }) => i.id === p1.id)).toBe(false);
  });
});

describe("hints (solo)", () => {
  test("T-31/T-32/T-35 charged once, private per user; B-23 empty hint rejected; T-34 not started", async () => {
    const ev = await makeEvent();
    const [p1, p2] = [await joined(ev), await joined(ev)];
    const url = `/events/${ev.event.id}/challenges/${ev.ec.id}/hint`;
    const a = await call("POST", url, p1.cookie);
    expect(a.body).toEqual({ hint: "look at headers", charged: -20 });
    expect((await call("POST", url, p1.cookie)).body.charged).toBe(0);
    await Promise.all([call("POST", url, p2.cookie), call("POST", url, p2.cookie), call("POST", url, p2.cookie)]);
    const hints = (await rows(ev.ec.id)).filter((r) => r.type === "hint");
    expect(hints).toHaveLength(2);
    const p3 = await joined(ev);
    expect((await call("GET", `/events/${ev.event.id}/board`, p3.cookie)).body.challenges[0].hint).toBeNull();
    await prisma.challenge.update({ where: { id: ev.challenge.id }, data: { hint: "" } });
    expect((await call("POST", url, p3.cookie)).body.error.code).toBe("NO_HINT");
    const future = await makeEvent("solo", { run: [5, 60] });
    const f = await joined(future);
    const r = await call("POST", `/events/${future.event.id}/challenges/${future.ec.id}/hint`, f.cookie);
    expect(r.status).toBe(403);
    expect(await rows(future.ec.id)).toHaveLength(0);
  });
  test("hints cannot be bought after the event ends", async () => {
    const ev = await makeEvent("solo", { run: [-60, -1] });
    const p = await joined(ev);
    expect((await call("POST", `/events/${ev.event.id}/challenges/${ev.ec.id}/hint`, p.cookie)).body.error.code).toBe("EVENT_ENDED");
  });
});

describe("scoreboards", () => {
  test("T-36 tie broken by who reached the score first; admins excluded", async () => {
    const ev = await makeEvent();
    const [p1, p2] = [await joined(ev), await joined(ev)];
    const base = { type: "answer" as const, eventId: ev.event.id, eventChallengeId: ev.ec.id, teamId: null };
    const c2 = await prisma.challenge.create({ data: { name: "c2", answer: "x" } });
    const ec2 = await prisma.eventChallenge.create({ data: { eventId: ev.event.id, challengeId: c2.id, successScore: 150 } });
    await prisma.scoreTransaction.create({ data: { ...base, status: "success", score: 150, userId: p1.id, createdAt: new Date("2026-01-01T10:00:00Z") } });
    await prisma.scoreTransaction.create({ data: { ...base, eventChallengeId: ec2.id, status: "success", score: 150, userId: p2.id, createdAt: new Date("2026-01-01T09:00:00Z") } });
    const sb = (await call("GET", `/events/${ev.event.id}/scoreboard`, p1.cookie)).body;
    expect(sb.individuals.map((i: { id: string; rank: number }) => [i.id, i.rank])).toEqual([[p2.id, 1], [p1.id, 2]]);
    expect((await call("GET", `/events/${ev.event.id}/scoreboard`, (await signUp()).cookie)).body.error.code).toBe("NOT_JOINED");
    const pub = (await call("GET", `/public/events/${ev.event.id}/scoreboard`)).body;
    expect(pub.individuals).toEqual(JSON.parse(JSON.stringify(sb.individuals)));
  });
  test("T-39 hidden or unpublished events are 404 on the public scoreboard and absent from the list", async () => {
    const past = await makeEvent("solo", { publish: [-120, -1] });
    const deleted = await makeEvent();
    await prisma.event.update({ where: { id: deleted.event.id }, data: { status: "deleted" } });
    for (const e of [past, deleted]) expect((await call("GET", `/public/events/${e.event.id}/scoreboard`)).status).toBe(404);
    const list = (await call("GET", "/public/events")).body as { id: string }[];
    expect(list.some((e) => e.id === past.event.id || e.id === deleted.event.id)).toBe(false);
    expect(JSON.stringify(list)).not.toContain('"code"');
  });
});

describe("files (T-53)", () => {
  test("participant gets a signed redirect; non-participant 403; deleted file 404", async () => {
    const ev = await makeEvent();
    const file = await prisma.challengeResource.create({ data: { challengeId: ev.challenge.id, fileKey: `challenges/${ev.challenge.id}/x-a.txt`, fileName: "a.txt", size: 3 } });
    const p = await joined(ev);
    const ok = await call("GET", `/challenge-files/${file.id}/download?eventId=${ev.event.id}`, p.cookie);
    expect(ok.status).toBe(302);
    expect(ok.headers.get("location")).toContain("a.txt");
    expect((await call("GET", `/challenge-files/${file.id}/download?eventId=${ev.event.id}`, (await signUp()).cookie)).status).toBe(403);
    await prisma.challengeResource.update({ where: { id: file.id }, data: { status: "deleted" } });
    expect((await call("GET", `/challenge-files/${file.id}/download?eventId=${ev.event.id}`, p.cookie)).status).toBe(404);
  });
});

describe("scoreboard extras (solvedCount, lastSolvedAt, firstBloods)", () => {
  test("solvedCount and lastSolvedAt count correct solves only, same on player and public boards", async () => {
    const ev = await makeEvent();
    const [p1, p2] = [await joined(ev), await joined(ev)];
    await call("POST", `/events/${ev.event.id}/challenges/${ev.ec.id}/hint`, p1.cookie);
    await submit(ev, p1.cookie, "wrong");
    await submit(ev, p1.cookie, "CoE{h3llo}");
    const solve = (await rows(ev.ec.id)).find((r) => r.status === "first_blood")!;
    const sb = (await call("GET", `/events/${ev.event.id}/scoreboard`, p1.cookie)).body;
    const me = sb.individuals.find((i: { id: string }) => i.id === p1.id);
    expect(me).toMatchObject({ solvedCount: 1, lastSolvedAt: solve.createdAt.toISOString() });
    expect(sb.individuals.find((i: { id: string }) => i.id === p2.id)).toMatchObject({ solvedCount: 0, lastSolvedAt: null });
    await call("POST", `/events/${ev.event.id}/challenges/${ev.ec.id}/hint`, p2.cookie); // hint row is not a solve
    const pub = (await call("GET", `/public/events/${ev.event.id}/scoreboard`)).body;
    expect(pub.individuals.find((i: { id: string }) => i.id === p2.id)).toMatchObject({ solvedCount: 0, lastSolvedAt: null });
  });
  test("team rows count the team's solves", async () => {
    const ev = await makeEvent("team", { run: [30, 90] });
    const p = await joined(ev);
    const team = (await call("POST", `/events/${ev.event.id}/teams`, p.cookie, { name: "Solvers" })).body.id as string;
    await prisma.event.update({ where: { id: ev.event.id }, data: { startedAt: new Date(Date.now() - MIN) } });
    await submit(ev, p.cookie, "CoE{h3llo}");
    const sb = (await call("GET", `/events/${ev.event.id}/scoreboard`, p.cookie)).body;
    expect(sb.teams.find((t: { id: string }) => t.id === team).solvedCount).toBe(1);
    expect(sb.teams.find((t: { id: string }) => t.id === team).lastSolvedAt).not.toBeNull();
  });
  test("public firstBloods: newest first, published challenges only, team names, no answers or hints", async () => {
    const ev = await makeEvent("team", { run: [30, 90] });
    const [a, b] = [await joined(ev), await joined(ev)];
    const alpha = (await call("POST", `/events/${ev.event.id}/teams`, a.cookie, { name: "Alpha" })).body.id as string;
    const beta = (await call("POST", `/events/${ev.event.id}/teams`, b.cookie, { name: "Beta" })).body.id as string;
    const cat = await prisma.category.create({ data: { name: `cat${tag()}` } });
    const c2 = await prisma.challenge.create({ data: { name: `C2 ${ev.code}`, answer: "x", categoryId: cat.id } });
    const ec2 = await prisma.eventChallenge.create({ data: { eventId: ev.event.id, challengeId: c2.id } });
    const c3 = await prisma.challenge.create({ data: { name: `Hidden ${ev.code}`, answer: "y" } });
    const ec3 = await prisma.eventChallenge.create({ data: { eventId: ev.event.id, challengeId: c3.id, status: "deleted" } });
    const fb = { type: "answer" as const, status: "first_blood" as const, score: 1, eventId: ev.event.id };
    await prisma.scoreTransaction.create({ data: { ...fb, eventChallengeId: ev.ec.id, userId: a.id, teamId: alpha, createdAt: new Date("2026-01-01T09:00:00Z") } });
    await prisma.scoreTransaction.create({ data: { ...fb, eventChallengeId: ec2.id, userId: b.id, teamId: beta, createdAt: new Date("2026-01-01T10:00:00Z") } });
    await prisma.scoreTransaction.create({ data: { ...fb, eventChallengeId: ec3.id, userId: b.id, teamId: beta, createdAt: new Date("2026-01-01T11:00:00Z") } });
    const pub = await call("GET", `/public/events/${ev.event.id}/scoreboard`);
    expect(pub.status).toBe(200);
    expect(pub.body.firstBloods).toEqual([
      { challengeName: c2.name, category: cat.name, holderName: "Beta", at: "2026-01-01T10:00:00.000Z" },
      { challengeName: ev.challenge.name, category: null, holderName: "Alpha", at: "2026-01-01T09:00:00.000Z" },
    ]);
    const text = JSON.stringify(pub.body);
    for (const secret of ["h3llo", "look at headers", "Hidden", '"code"', "@test.local"]) expect(text).not.toContain(secret);
    // the signed-in board does not gain the feed (public projector only)
    expect((await call("GET", `/events/${ev.event.id}/scoreboard`, a.cookie)).body.firstBloods).toBeUndefined();
  });
  test("solo firstBloods drop a competitor who was removed from the event", async () => {
    const ev = await makeEvent();
    const p = await joined(ev);
    expect((await submit(ev, p.cookie, "CoE{h3llo}")).body.result).toBe("first_blood");
    const feed = async () => (await call("GET", `/public/events/${ev.event.id}/scoreboard`)).body.firstBloods;
    expect(await feed()).toHaveLength(1);
    await prisma.eventRole.updateMany({ where: { eventId: ev.event.id, userId: p.id }, data: { status: "deleted" } });
    expect(await feed()).toEqual([]);
  });
});

describe("public event list extras (teamCount, challengeCount, leader)", () => {
  const find = async (id: string) => ((await call("GET", "/public/events")).body as any[]).find((e) => e.id === id);
  test("solo: entrants, published challenges, leader = rank 1 of the scoreboard; null before anyone scores", async () => {
    const ev = await makeEvent();
    const [p1, p2] = [await joined(ev), await joined(ev)];
    const c2 = await prisma.challenge.create({ data: { name: `C2 ${ev.code}`, answer: "x" } });
    await prisma.eventChallenge.create({ data: { eventId: ev.event.id, challengeId: c2.id, status: "deleted" } });
    expect(await find(ev.event.id)).toMatchObject({ teamCount: 2, challengeCount: 1, leader: null });
    await submit(ev, p2.cookie, "CoE{h3llo}");
    await submit(ev, p1.cookie, "CoE{h3llo}");
    const sb = (await call("GET", `/public/events/${ev.event.id}/scoreboard`)).body;
    expect((await find(ev.event.id)).leader).toEqual({ name: sb.individuals[0].name, score: 250 });
    expect(sb.individuals[0].id).toBe(p2.id);
  });
  test("team: counts active teams and leader is a team", async () => {
    const ev = await makeEvent("team", { run: [30, 90] });
    const [a, b] = [await joined(ev), await joined(ev)];
    const alpha = (await call("POST", `/events/${ev.event.id}/teams`, a.cookie, { name: "Alpha" })).body.id as string;
    await call("POST", `/events/${ev.event.id}/teams`, b.cookie, { name: "Beta" });
    await prisma.event.update({ where: { id: ev.event.id }, data: { startedAt: new Date(Date.now() - MIN) } });
    await submit(ev, b.cookie, "CoE{h3llo}");
    expect(await find(ev.event.id)).toMatchObject({ teamCount: 2, challengeCount: 1, leader: { name: "Beta", score: 250 } });
    await prisma.team.update({ where: { id: alpha }, data: { status: "deleted" } });
    expect((await find(ev.event.id)).teamCount).toBe(1);
  });
});

describe("join by code", () => {
  const byCode = (cookie: string, code: string) => call("POST", "/events/join-by-code", cookie, { code });
  test("signed-out is 401; exact code joins and returns the event id; idempotent", async () => {
    const ev = await makeEvent();
    expect((await byCode("", ev.code)).status).toBe(401);
    const u = await signUp();
    expect((await byCode(u.cookie, ev.code.toLowerCase())).body.error.code).toBe("CODE_MISMATCH");
    expect((await byCode(u.cookie, "")).status).toBe(422);
    const ok = await byCode(u.cookie, ev.code);
    expect(ok.status).toBe(200);
    expect(ok.body).toEqual({ eventId: ev.event.id, joined: true });
    expect((await byCode(u.cookie, ev.code)).status).toBe(200);
    expect(await prisma.eventRole.count({ where: { eventId: ev.event.id, userId: u.id } })).toBe(1);
  });
  test("unknown, closed, unpublished and deleted events all give the same error (code existence not revealed)", async () => {
    const closed = await makeEvent("solo", { register: [-60, -1] });
    const hidden = await makeEvent("solo", { publish: [10, 120] });
    const deleted = await makeEvent();
    await prisma.event.update({ where: { id: deleted.event.id }, data: { status: "deleted" } });
    const u = await signUp();
    const unknown = await byCode(u.cookie, `nope${tag()}`);
    expect(unknown.status).toBe(400);
    for (const e of [closed, hidden, deleted]) expect(await byCode(u.cookie, e.code)).toMatchObject({ status: 400, body: unknown.body });
    expect(await prisma.eventRole.count({ where: { userId: u.id } })).toBe(0);
    expect((await byCode(await admin(), closed.code)).body.eventId).toBe(closed.event.id); // admin bypass, as on /events/:id/join
  });
  test("contributors still cannot compete; attempts are rate limited per user", async () => {
    const ev = await makeEvent();
    const staff = await signUp();
    await prisma.eventRole.create({ data: { eventId: ev.event.id, userId: staff.id, role: "contributor" } });
    expect((await byCode(staff.cookie, ev.code)).body.error.code).toBe("CONTRIBUTOR_CANNOT_COMPETE");
    const u = await signUp();
    for (let i = 0; i < SUBMIT_LIMIT.max; i++) expect((await byCode(u.cookie, `guess${i}`)).status).toBe(400);
    expect((await byCode(u.cookie, ev.code)).status).toBe(429);
    // the older /events/:id/join shares the same per-user budget, so it is no way around the limit
    expect((await call("POST", `/events/${ev.event.id}/join`, u.cookie, { code: ev.code })).status).toBe(429);
    const v = await signUp();
    for (let i = 0; i < SUBMIT_LIMIT.max; i++) expect((await call("POST", `/events/${ev.event.id}/join`, v.cookie, { code: `guess${i}` })).status).toBe(400);
    expect((await byCode(v.cookie, ev.code)).status).toBe(429);
  });
});

describe("ctf-events publishing", () => {
  const config = env as { PUBSUB_TOPIC: string };
  const original = config.PUBSUB_TOPIC;
  let sent: any[] = [];
  let status = 200;
  let fetchSpy: ReturnType<typeof spyOn>;
  beforeEach(() => {
    config.PUBSUB_TOPIC = "projects/p/topics/ctf-events";
    sent = [];
    status = 200;
    fetchSpy = spyOn(globalThis, "fetch").mockImplementation((async (url: string, init: RequestInit) => {
      if (url.startsWith("http://metadata.google.internal/")) return Response.json({ access_token: "tok" });
      expect(url).toBe("https://pubsub.googleapis.com/v1/projects/p/topics/ctf-events:publish");
      expect(new Headers(init.headers).get("authorization")).toBe("Bearer tok");
      sent.push(JSON.parse(Buffer.from(JSON.parse(init.body as string).messages[0].data, "base64").toString()));
      const res = new Response("{}", { status });
      Object.defineProperty(res, "url", { value: url });
      return res;
    }) as unknown as typeof fetch);
  });
  afterEach(() => {
    config.PUBSUB_TOPIC = original;
    fetchSpy.mockRestore();
  });

  test("one message per scoring solve, matching the ledger row; nothing for fail, repeat or admin preview", async () => {
    const ev = await makeEvent();
    const [p1, p2] = [await joined(ev), await joined(ev)];
    await submit(ev, await admin(), "CoE{h3llo}");
    await submit(ev, p1.cookie, "wrong");
    expect(sent).toEqual([]);
    await submit(ev, p1.cookie, "CoE{h3llo}");
    await submit(ev, p1.cookie, "CoE{h3llo}");
    await submit(ev, p2.cookie, "CoE{h3llo}");
    const solves = (await rows(ev.ec.id)).filter((r) => r.status !== "fail");
    expect(sent).toEqual([[p1, "first_blood", 250], [p2, "success", 100]].map(([p, result, score], i) => ({
      id: solves[i]!.id, result, occurredAt: solves[i]!.createdAt.toISOString(),
      event: { id: ev.event.id, name: ev.event.name },
      challenge: { id: ev.ec.id, name: ev.challenge.name, category: null },
      solver: { type: "solo", id: (p as typeof p1).id, name: (p as typeof p1).name }, score,
    })));
  });
  test("team events name the team, not the member", async () => {
    const ev = await makeEvent("team");
    const p = await joined(ev);
    const team = await prisma.team.create({ data: { eventId: ev.event.id, name: `T ${tag()}`, members: { create: { userId: p.id } } } });
    expect((await submit(ev, p.cookie, "CoE{h3llo}")).body.result).toBe("first_blood");
    expect(sent.map((m) => m.solver)).toEqual([{ type: "team", id: team.id, name: team.name }]);
    expect(JSON.stringify(sent)).not.toContain(p.id);
  });
  test("events outside the publish window are not sent", async () => {
    const ev = await makeEvent("solo", { publish: [-120, -1] });
    const p = await joined(ev);
    expect((await submit(ev, p.cookie, "CoE{h3llo}")).body.result).toBe("first_blood");
    expect(sent).toEqual([]);
  });
  test("a Pub/Sub failure does not fail the submission", async () => {
    status = 503;
    const ev = await makeEvent();
    const p = await joined(ev);
    expect((await submit(ev, p.cookie, "CoE{h3llo}")).body).toEqual({ result: "first_blood", score: 250, preview: false });
    expect(sent).toHaveLength(1);
    expect(await rows(ev.ec.id)).toHaveLength(1);
  });
});
