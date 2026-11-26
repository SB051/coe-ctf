import { describe, expect, test } from "bun:test";
import { app } from "../../app";

// Integration: needs docker-compose Postgres (migrated + seeded). Requests go through app.handle, no port.
const url = (p: string) => `http://localhost${p}`;
const json = (body: unknown, cookie = "") =>
  ({ method: "POST", headers: { "content-type": "application/json", origin: process.env.APP_URL!, cookie }, body: JSON.stringify(body) }) as RequestInit;
const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

describe("system feature + auth macros", () => {
  test("health", async () => {
    const res = await app.handle(new Request(url("/api/health")));
    expect(await res.json()).toEqual({ ok: true });
  });

  test("signed-out /me returns the error contract", async () => {
    const res = await app.handle(new Request(url("/api/me")));
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: { code: "UNAUTHENTICATED", message: "กรุณาเข้าสู่ระบบก่อน" } });
  });

  test("register -> /me works, admin route is 403", async () => {
    const tag = `u${Date.now()}`;
    const signUp = await app.handle(
      new Request(url("/api/auth/sign-up/email"), json({ email: `${tag}@test.local`, password: "password123", name: tag, username: tag, firstName: "ทดสอบ", lastName: "ระบบ" })),
    );
    expect(signUp.status).toBe(200);
    const cookie = cookieOf(signUp);
    const me = await (await app.handle(new Request(url("/api/me"), { headers: { cookie } }))).json();
    expect(me.username).toBe(tag);
    expect(me.roles).toEqual(["user"]);
    const admin = await app.handle(new Request(url("/api/admin/ping"), { headers: { cookie } }));
    expect(admin.status).toBe(403);
  });

  test("seeded admin signs in by username and passes role guard", async () => {
    const res = await app.handle(
      new Request(url("/api/auth/sign-in/username"), json({ username: "admin", password: process.env.SEED_ADMIN_PASSWORD })),
    );
    expect(res.status).toBe(200);
    const ping = await app.handle(new Request(url("/api/admin/ping"), { headers: { cookie: cookieOf(res) } }));
    expect(await ping.json()).toEqual({ ok: true, by: "admin" });
  });

  test("unknown route uses the error contract", async () => {
    const res = await app.handle(new Request(url("/api/nope")));
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("NOT_FOUND");
  });
});
