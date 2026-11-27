import { prisma } from "@coe-ctf/db";
import { beforeAll, describe, expect, test } from "bun:test";
import { app } from "../../app";
import * as svc from "./service";
import { generatePassword } from "./service";

// Integration: needs Postgres migrated + seeded. Names are unique per run; nothing is truncated.
const url = (p: string) => `http://localhost/api${p}`;
const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
const call = (method: string, path: string, cookie = "", body?: unknown) =>
  app.handle(
    new Request(url(path), {
      method,
      headers: { cookie, origin: process.env.APP_URL!, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
const signIn = async (username: string, password: string) => {
  const res = await call("POST", "/auth/sign-in/username", "", { username, password });
  return { status: res.status, cookie: cookieOf(res) };
};

const run = `t${Date.now()}`;
let n = 0;
const newUser = (over: Record<string, unknown> = {}) => {
  const tag = `${run}_${n++}`;
  return { username: tag, name: `ผู้เล่น ${tag}`, firstName: "ทดสอบ", lastName: "ระบบ", email: `${tag}@test.local`, password: "password123", roles: ["user"], ...over };
};

let adminCookie = "";
let adminId = "";
let userCookie = "";

beforeAll(async () => {
  adminCookie = (await signIn("admin", process.env.SEED_ADMIN_PASSWORD!)).cookie;
  adminId = (await (await call("GET", "/me", adminCookie)).json()).id;
  const { roles: _, ...u } = newUser(); // sign-up refuses `roles` (input: false)
  expect((await call("POST", "/auth/sign-up/email", "", u)).status).toBe(200);
  userCookie = (await signIn(u.username, u.password)).cookie;
});

const create = async (over: Record<string, unknown> = {}) => {
  const body = newUser(over);
  const res = await call("POST", "/admin/accounts", adminCookie, body);
  return { res, body, user: res.status === 200 ? await res.json() : null };
};

describe("ADM-T1 permissions", () => {
  const routes: Array<[string, string]> = [
    ["GET", "/admin/accounts"],
    ["GET", "/admin/accounts/organizations"],
    ["POST", "/admin/accounts"],
    ["GET", `/admin/accounts/${crypto.randomUUID()}`],
    ["PUT", `/admin/accounts/${crypto.randomUUID()}`],
    ["POST", `/admin/accounts/${crypto.randomUUID()}/suspend`],
    ["POST", `/admin/accounts/${crypto.randomUUID()}/recover`],
    ["POST", `/admin/accounts/${crypto.randomUUID()}/reset-password`],
  ];
  test.each(routes)("%s %s: anonymous 401, non-admin 403", async (method, path) => {
    const body = method === "GET" ? undefined : newUser();
    expect((await call(method, path, "", body)).status).toBe(401);
    const res = await call(method, path, userCookie, body);
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("FORBIDDEN");
  });
});

describe("create (ADM-R2)", () => {
  test("ADM-T4: roles [user, admin] are saved as a flat list and the user can sign in", async () => {
    const { res, body, user } = await create({ roles: ["user", "admin"], username: `${run}_Mixed` });
    expect(res.status).toBe(200);
    expect(user.roles).toEqual(["user", "admin"]);
    expect(user.status).toBe("active");
    expect(user.username).toBe(`${run}_mixed`);
    expect(user.lastLoginAt).toBeNull();
    expect((await signIn(body.username, body.password)).status).toBe(200);
  });

  test("duplicate username / email -> 409 with stable codes", async () => {
    const { body } = await create();
    const dupUser = await call("POST", "/admin/accounts", adminCookie, newUser({ username: body.username.toUpperCase() }));
    expect(dupUser.status).toBe(409);
    expect((await dupUser.json()).error.code).toBe("USERNAME_TAKEN");
    const dupEmail = await call("POST", "/admin/accounts", adminCookie, newUser({ email: body.email.toUpperCase() }));
    expect(dupEmail.status).toBe(409);
    expect((await dupEmail.json()).error.code).toBe("EMAIL_TAKEN");
  });

  test("validation: missing password, bad role, empty roles, bad phone -> 422", async () => {
    for (const over of [{ password: "" }, { roles: ["root"] }, { roles: [] }, { phoneNumber: "08123" }, { phoneNumber: "08x2345678" }]) {
      const res = await call("POST", "/admin/accounts", adminCookie, newUser(over));
      expect(res.status).toBe(422);
    }
  });
});

describe("list (ADM-R1)", () => {
  test("ADM-T3: search over display name, email, phone (case-insensitive) + filters + pagination", async () => {
    const phone = `08${String(Date.now()).slice(-8)}`;
    const { user } = await create({ phoneNumber: phone, roles: ["staff"] });
    const byPhone = await (await call("GET", `/admin/accounts?search=${phone.slice(2)}`, adminCookie)).json();
    expect(byPhone.items.map((u: { id: string }) => u.id)).toContain(user.id);
    const byEmail = await (await call("GET", `/admin/accounts?search=${user.email.toUpperCase()}`, adminCookie)).json();
    expect(byEmail.items).toHaveLength(1);
    const staff = await (await call("GET", `/admin/accounts?role=staff&search=${run}`, adminCookie)).json();
    expect(staff.items.every((u: { roles: string[] }) => u.roles.includes("staff"))).toBe(true);
    const paged = await (await call("GET", `/admin/accounts?search=${run}&pageSize=2&page=2`, adminCookie)).json();
    expect(paged).toMatchObject({ page: 2, pageSize: 2 });
    expect(paged.items.length).toBeLessThanOrEqual(2);
    expect(paged.total).toBeGreaterThanOrEqual(3);
  });

  test("bad page / status -> 422, not 500 (BUG-5)", async () => {
    expect((await call("GET", "/admin/accounts?page=0", adminCookie)).status).toBe(422);
    expect((await call("GET", "/admin/accounts?page=abc", adminCookie)).status).toBe(422);
    expect((await call("GET", "/admin/accounts?status=disactive", adminCookie)).status).toBe(422);
  });

  test("detail: unknown id -> 404, malformed id -> 422", async () => {
    expect((await call("GET", `/admin/accounts/${crypto.randomUUID()}`, adminCookie)).status).toBe(404);
    expect((await call("GET", "/admin/accounts/nope", adminCookie)).status).toBe(422);
  });
});

describe("edit (ADM-R3, ADM-R4)", () => {
  test("ADM-T5: edit leaves the password unchanged", async () => {
    const { body, user } = await create();
    const res = await call("PUT", `/admin/accounts/${user.id}`, adminCookie, { ...body, password: undefined, name: `ชื่อใหม่ ${body.username}`, roles: ["user", "staff"] });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ name: `ชื่อใหม่ ${body.username}`, roles: ["user", "staff"] });
    expect((await signIn(body.username, body.password)).status).toBe(200);
  });

  test("ADM-T6: email of another user -> EMAIL_TAKEN", async () => {
    const a = await create();
    const b = await create();
    const res = await call("PUT", `/admin/accounts/${b.user.id}`, adminCookie, { ...b.body, email: a.body.email });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("EMAIL_TAKEN");
  });

  test("ADM-T9: admin cannot remove own admin role", async () => {
    const me = await (await call("GET", `/admin/accounts/${adminId}`, adminCookie)).json();
    const res = await call("PUT", `/admin/accounts/${adminId}`, adminCookie, {
      username: me.username, name: me.name, firstName: me.firstName, lastName: me.lastName, email: me.email, roles: ["user"],
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error.code).toBe("CANNOT_DEMOTE_SELF");
  });

  test("ADM-T9: the last active admin cannot be demoted or suspended", async () => {
    // Through the API the actor is always another active admin, so this guards races. Exercise the service
    // directly with an actor id that is not an admin, while the seed admin is the only active admin.
    const others = await prisma.user.findMany({ where: { status: "active", roles: { has: "admin" }, id: { not: adminId } }, select: { id: true } });
    await prisma.user.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { status: "suspended" } });
    try {
      const me = await svc.getUser(adminId);
      const input = { username: me.username!, name: me.name, firstName: me.firstName, lastName: me.lastName, email: me.email, roles: ["user" as const] };
      expect(svc.updateUser(crypto.randomUUID(), adminId, input)).rejects.toMatchObject({ code: "LAST_ADMIN" });
      expect(svc.suspendUser(crypto.randomUUID(), adminId)).rejects.toMatchObject({ code: "LAST_ADMIN" });
      expect((await svc.getUser(adminId)).roles).toContain("admin");
    } finally {
      await prisma.user.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { status: "active" } });
    }
  });
});

describe("suspend / recover / reset password", () => {
  test("ADM-T7 + ACC-T10: suspend ends sessions and blocks sign-in; recover restores it", async () => {
    const { body, user } = await create();
    const { cookie } = await signIn(body.username, body.password);
    expect((await call("GET", "/me", cookie)).status).toBe(200);
    const res = await call("POST", `/admin/accounts/${user.id}/suspend`, adminCookie);
    expect((await res.json()).status).toBe("suspended");
    expect((await call("GET", "/me", cookie)).status).toBe(401);
    expect((await signIn(body.username, body.password)).status).not.toBe(200);
    expect((await (await call("POST", `/admin/accounts/${user.id}/recover`, adminCookie)).json()).status).toBe("active");
    expect((await signIn(body.username, body.password)).status).toBe(200);
  });

  test("admin cannot suspend or reset themselves", async () => {
    const s = await call("POST", `/admin/accounts/${adminId}/suspend`, adminCookie);
    expect((await s.json()).error.code).toBe("CANNOT_SUSPEND_SELF");
    const r = await call("POST", `/admin/accounts/${adminId}/reset-password`, adminCookie);
    expect((await r.json()).error.code).toBe("CANNOT_RESET_SELF");
  });

  test("ADM-T8: reset issues a random one-time password, old one stops working, sessions end", async () => {
    const { body, user } = await create();
    const { cookie } = await signIn(body.username, body.password);
    const a = await (await call("POST", `/admin/accounts/${user.id}/reset-password`, adminCookie)).json();
    const b = await (await call("POST", `/admin/accounts/${user.id}/reset-password`, adminCookie)).json();
    expect(a.password).not.toBe("admin");
    expect(a.password).not.toBe(b.password);
    expect((await call("GET", "/me", cookie)).status).toBe(401);
    expect((await signIn(body.username, body.password)).status).not.toBe(200);
    expect((await signIn(body.username, a.password)).status).not.toBe(200);
    expect((await signIn(body.username, b.password)).status).toBe(200);
    expect((await prisma.user.findUniqueOrThrow({ where: { id: user.id } })).mustChangePassword).toBe(true);
  });

  test("unknown user -> 404", async () => {
    for (const action of ["suspend", "recover", "reset-password"])
      expect((await call("POST", `/admin/accounts/${crypto.randomUUID()}/${action}`, adminCookie)).status).toBe(404);
  });

  test("generatePassword: length, alphabet, no repeats", () => {
    const ps = Array.from({ length: 50 }, () => generatePassword());
    expect(ps.every((p) => /^[A-HJ-NP-Za-km-z2-9]{16}$/.test(p))).toBe(true);
    expect(new Set(ps).size).toBe(50);
  });
});
