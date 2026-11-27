import { prisma } from "@coe-ctf/db";
import { describe, expect, test } from "bun:test";
import { app } from "../../app";
import { googleEmailRule } from "../../lib/auth";
import { profileErrors, sniffImage } from "./service";

// Integration: needs docker-compose Postgres (migrated + seeded) + MinIO. Unique names per run.
const url = (p: string) => `http://localhost${p}`;
const origin = process.env.APP_URL!;
const send = (method: string, path: string, body?: unknown, cookie = "") =>
  app.handle(
    new Request(url(path), {
      method,
      headers: { "content-type": "application/json", origin, cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
let n = 0;
const tag = () => `a${Date.now().toString(36)}${n++}`;

async function signUp(over: Record<string, string> = {}) {
  const t = tag();
  const body = { email: `${t}@test.local`, password: "password123", name: t, username: t, firstName: "ทด", lastName: "สอบ", ...over };
  const res = await send("POST", "/api/auth/sign-up/email", body);
  return { res, t, body, cookie: cookieOf(res) };
}
const userBy = (username: string) => prisma.user.findUniqueOrThrow({ where: { username } });
const signIn = (username: string, password: string) => send("POST", "/api/auth/sign-in/username", { username, password });

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const upload = (cookie: string, bytes: Uint8Array<ArrayBuffer>, name: string, type: string) => {
  const fd = new FormData();
  fd.append("file", new File([bytes], name, { type }));
  return app.handle(new Request(url("/api/profile/avatar"), { method: "POST", headers: { origin, cookie }, body: fd }));
};

describe("pure rules", () => {
  test("sniffImage trusts bytes, not names", () => {
    expect(sniffImage(png)).toBe("image/png");
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(sniffImage(new TextEncoder().encode("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffImage(new TextEncoder().encode("GIF89a"))).toBeNull();
  });

  test("ACC-T15 phone messages", () => {
    const base = { name: "n", firstName: "f", lastName: "l", organizationId: null };
    expect(profileErrors({ ...base, phoneNumber: "08123" }).phoneNumber).toBe("หมายเลขโทรศัพท์ต้องมี 10 หลัก");
    expect(profileErrors({ ...base, phoneNumber: "08x2345678" }).phoneNumber).toBe("กรุณากรอกเฉพาะตัวเลข 10 หลักเท่านั้น");
    expect(profileErrors({ ...base, phoneNumber: "" })).toEqual({});
    expect(profileErrors({ ...base, phoneNumber: "0812345678" })).toEqual({});
  });

  test("G-T4 Google sign-in requires email_verified", () => {
    expect(googleEmailRule("google", false)?.error).toBe("GOOGLE_EMAIL_NOT_VERIFIED");
    expect(googleEmailRule("google", undefined)?.error).toBe("GOOGLE_EMAIL_NOT_VERIFIED");
    expect(googleEmailRule("google", true)).toBeUndefined();
    expect(googleEmailRule(undefined, false)).toBeUndefined();
  });
});

describe("register / login", () => {
  test("ACC-T1 register creates an active user with role user", async () => {
    const { res, t } = await signUp();
    expect(res.status).toBe(200);
    const u = await userBy(t);
    expect(u.status).toBe("active");
    expect(u.roles).toEqual(["user"]);
  });

  test("ACC-T2/T3 duplicate username, email (case-insensitive) and display name are refused", async () => {
    const a = await signUp();
    const dupUser = await send("POST", "/api/auth/sign-up/email", { ...a.body, email: `${tag()}@test.local`, name: tag(), username: a.t.toUpperCase() });
    expect((await dupUser.json()).code).toBe("USERNAME_IS_ALREADY_TAKEN");
    const t2 = tag();
    const dupEmail = await send("POST", "/api/auth/sign-up/email", { ...a.body, email: a.body.email.toUpperCase(), name: t2, username: t2 });
    expect(dupEmail.status).not.toBe(200);
    const t3 = tag();
    const dupName = await send("POST", "/api/auth/sign-up/email", { ...a.body, email: `${t3}@test.local`, username: t3, name: a.t.toUpperCase() });
    expect((await dupName.json()).code).toBe("DISPLAY_NAME_TAKEN");
    expect(await prisma.user.count({ where: { username: { in: [t2, t3] } } })).toBe(0);
  });

  test("ACC-T5 sign-in updates last_login_at", async () => {
    const { t } = await signUp();
    await prisma.user.update({ where: { username: t }, data: { lastLoginAt: null } });
    expect((await signIn(t, "password123")).status).toBe(200);
    expect((await userBy(t)).lastLoginAt).not.toBeNull();
  });

  test("ACC-T6 wrong password and unknown user look identical", async () => {
    const { t } = await signUp();
    const a = await signIn(t, "wrong-password");
    const b = await signIn(`nobody${t}`, "wrong-password");
    expect(a.status).toBe(b.status);
    expect((await a.json()).code).toBe((await b.json()).code);
  });

  test("ACC-T10 a user suspended mid-session is signed out on the next request", async () => {
    const { t } = await signUp();
    const cookie = cookieOf(await signIn(t, "password123"));
    expect((await send("GET", "/api/profile", undefined, cookie)).status).toBe(200);
    await prisma.user.update({ where: { username: t }, data: { status: "suspended" } });
    expect((await send("GET", "/api/profile", undefined, cookie)).status).toBe(401);
  });

  test("password change clears must_change_password (set by an admin reset)", async () => {
    const { t } = await signUp();
    const cookie = cookieOf(await signIn(t, "password123"));
    await prisma.user.update({ where: { username: t }, data: { mustChangePassword: true } });
    expect((await (await send("GET", "/api/profile", undefined, cookie)).json()).mustChangePassword).toBe(true);
    const r = await send("PUT", "/api/profile/password", { currentPassword: "password123", newPassword: "password456", confirmPassword: "password456" }, cookie);
    expect(r.status).toBe(200);
    expect((await userBy(t)).mustChangePassword).toBe(false);
  });

  test("display names are unique in the database too (case-insensitive)", async () => {
    const { t } = await signUp();
    const other = await signUp();
    const err = await prisma.user
      .update({ where: { username: other.t }, data: { name: t.toUpperCase() } })
      .then(() => null, (e: unknown) => e);
    expect(String(err)).toMatch(/display_name|Unique constraint/);
  });

  test("ACC-T7 suspended user gets no session", async () => {
    const { t } = await signUp();
    await prisma.user.update({ where: { username: t }, data: { status: "suspended" } });
    const res = await signIn(t, "password123");
    expect(res.status).not.toBe(200);
    expect(cookieOf(res)).not.toContain("session_token=");
  });

  test("ACC-T9 there is no route that sets a password by user id; update-user bypass is disabled", async () => {
    const admin = await userBy("admin");
    for (const p of [`/api/user/${admin.id}/setup_password`, `/api/users/${admin.id}/password`]) {
      expect((await send("POST", p, { password: "x".repeat(10) })).status).toBe(404);
    }
    const { cookie } = await signUp();
    expect((await send("POST", "/api/auth/update-user", { name: "hijack" }, cookie)).status).toBe(404);
  });
});

describe("permissions", () => {
  test("ACC-T21 anonymous gets 401 on every self-service route", async () => {
    const calls: [string, string, unknown?][] = [
      ["GET", "/api/profile"],
      ["PUT", "/api/profile", { name: "x", firstName: "x", lastName: "x", phoneNumber: "", organizationId: null }],
      ["PUT", "/api/profile/setup", { name: "x", organizationId: null }],
      ["PUT", "/api/profile/organization", { organizationId: crypto.randomUUID() }],
      ["PUT", "/api/profile/password", { newPassword: "password123", confirmPassword: "password123" }],
      ["GET", "/api/organizations"],
    ];
    for (const [m, p, b] of calls) expect([m, p, (await send(m, p, b)).status]).toEqual([m, p, 401]);
    expect((await upload("", png, "a.png", "image/png")).status).toBe(401);
  });
});

describe("profile", () => {
  test("GET /profile returns own data, never password hashes", async () => {
    const { cookie, t } = await signUp();
    const res = await send("GET", "/api/profile", undefined, cookie);
    const body = await res.json();
    expect(body.username).toBe(t);
    expect(body.hasPassword).toBe(true);
    expect(JSON.stringify(body)).not.toContain("$argon2");
  });

  test("edit validates fields and display-name uniqueness", async () => {
    const other = await signUp();
    const { cookie } = await signUp();
    const ok = { name: tag(), firstName: "สม", lastName: "ชาย", phoneNumber: "0812345678", organizationId: null };
    const saved = await send("PUT", "/api/profile", ok, cookie);
    expect(saved.status).toBe(200);
    expect((await saved.json()).phoneNumber).toBe("0812345678");

    const bad = await send("PUT", "/api/profile", { ...ok, phoneNumber: "08123", firstName: " " }, cookie);
    expect(bad.status).toBe(422);
    const { error } = await bad.json();
    expect(error.details.fields).toEqual({ firstName: "กรอกชื่อ", phoneNumber: "หมายเลขโทรศัพท์ต้องมี 10 หลัก" });

    const dup = await send("PUT", "/api/profile", { ...ok, name: other.t.toUpperCase() }, cookie);
    expect((await dup.json()).error.details.fields.name).toBe("ชื่อที่แสดงนี้มีคนใช้แล้ว เลือกชื่ออื่น");
  });

  test("ACC-T13/T14 setup: taken name refused; no organization keeps the current one", async () => {
    const other = await signUp();
    const { cookie, t } = await signUp();
    const org = await prisma.organization.create({ data: { name: `org ${tag()}` } });
    await prisma.user.update({ where: { username: t }, data: { name: "", organizationId: org.id } });
    const dup = await send("PUT", "/api/profile/setup", { name: other.t, organizationId: null }, cookie);
    expect(dup.status).toBe(422);
    const name = tag();
    const ok = await send("PUT", "/api/profile/setup", { name, organizationId: null }, cookie);
    expect(ok.status).toBe(200);
    const u = await userBy(t);
    expect([u.name, u.organizationId]).toEqual([name, org.id]);
  });
});

describe("organization membership", () => {
  test("ORG-T1..T3 only active orgs can be listed and chosen", async () => {
    const { cookie, t } = await signUp();
    const a = await prisma.organization.create({ data: { name: `A ${tag()}` } });
    const c = await prisma.organization.create({ data: { name: `C ${tag()}`, status: "deleted" } });
    const list: { id: string }[] = await (await send("GET", "/api/organizations", undefined, cookie)).json();
    expect(list.some((o) => o.id === a.id)).toBe(true);
    expect(list.some((o) => o.id === c.id)).toBe(false);

    expect((await send("PUT", "/api/profile/organization", { organizationId: c.id }, cookie)).status).toBe(422);
    const res = await send("PUT", "/api/profile/organization", { organizationId: a.id }, cookie);
    expect((await res.json()).organization.id).toBe(a.id);
    expect((await userBy(t)).organizationId).toBe(a.id);
  });

  test("ORG-T4 logo of an org without image is 404", async () => {
    const o = await prisma.organization.create({ data: { name: `L ${tag()}` } });
    expect((await send("GET", `/api/organizations/${o.id}/logo`)).status).toBe(404);
    expect((await send("GET", `/api/organizations/not-a-uuid/logo`)).status).toBe(404);
  });
});

describe("avatar", () => {
  test("ACC-T16/T17 rejects non-images by content, and files over 2 MB", async () => {
    const { cookie } = await signUp();
    const html = new TextEncoder().encode("<html><script>alert(1)</script></html>");
    expect((await upload(cookie, html, "a.png", "image/png")).status).toBe(415);
    expect((await upload(cookie, new TextEncoder().encode("GIF89a...."), "a.gif", "image/gif")).status).toBe(415);
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(png);
    expect((await upload(cookie, big, "big.png", "image/png")).status).toBe(413);
  });

  test("ACC-T18 upload then anyone can GET it with the sniffed type and nosniff; unknown -> 404", async () => {
    const { cookie, t } = await signUp();
    // client lies about the type: served type must come from the bytes
    const res = await upload(cookie, png, "me.jpg", "text/html");
    expect(res.status).toBe(200);
    const { avatarUrl } = await res.json();
    const u = await userBy(t);
    expect(avatarUrl).toStartWith(`/api/avatars/${u.id}?v=`);
    expect(u.avatarKey).toStartWith(`avatars/${u.id}/`);

    const img = await send("GET", avatarUrl);
    expect(img.status).toBe(200);
    expect(img.headers.get("content-type")).toBe("image/png");
    expect(img.headers.get("x-content-type-options")).toBe("nosniff");
    expect(new Uint8Array(await img.arrayBuffer())).toEqual(png);

    // replacing removes nothing visible and keeps serving
    expect((await upload(cookie, png, "again.png", "image/png")).status).toBe(200);
    expect((await send("GET", `/api/avatars/${crypto.randomUUID()}`)).status).toBe(404);
    expect((await send("GET", "/api/avatars/not-a-uuid")).status).toBe(404);
  });
});

describe("password", () => {
  test("ACC-T19 wrong current password leaves the hash unchanged", async () => {
    const { cookie, t } = await signUp();
    const res = await send("PUT", "/api/profile/password", { currentPassword: "nope-nope", newPassword: "newpassword1", confirmPassword: "newpassword1" }, cookie);
    expect(res.status).toBe(422);
    expect((await res.json()).error.details.fields.currentPassword).toBe("รหัสผ่านปัจจุบันไม่ถูกต้อง");
    expect((await signIn(t, "password123")).status).toBe(200);
  });

  test("mismatched confirmation is refused", async () => {
    const { cookie } = await signUp();
    const res = await send("PUT", "/api/profile/password", { currentPassword: "password123", newPassword: "newpassword1", confirmPassword: "newpassword2" }, cookie);
    expect(res.status).toBe(422);
  });

  test("change password works, keeps this session, signs out the others", async () => {
    const { cookie, t } = await signUp();
    const other = cookieOf(await signIn(t, "password123"));
    const res = await send("PUT", "/api/profile/password", { currentPassword: "password123", newPassword: "newpassword1", confirmPassword: "newpassword1" }, cookie);
    expect(res.status).toBe(200);
    expect((await send("GET", "/api/profile", undefined, cookie)).status).toBe(200);
    expect((await send("GET", "/api/profile", undefined, other)).status).toBe(401);
    expect((await signIn(t, "password123")).status).not.toBe(200);
    expect((await signIn(t, "newpassword1")).status).toBe(200);
  });

  test("ACC-T11/T20 Google-only user: password login fails, then can set a password", async () => {
    const { cookie, t } = await signUp();
    const u = await userBy(t);
    // turn into a Google-only account: drop the credential row, add a google one
    await prisma.account.deleteMany({ where: { userId: u.id, providerId: "credential" } });
    await prisma.account.create({ data: { userId: u.id, providerId: "google", accountId: `g-${t}` } });
    expect((await signIn(t, "password123")).status).not.toBe(200);

    const profile = await (await send("GET", "/api/profile", undefined, cookie)).json();
    expect([profile.hasPassword, profile.providers]).toEqual([false, ["google"]]);
    const res = await send("PUT", "/api/profile/password", { newPassword: "brandnew123", confirmPassword: "brandnew123" }, cookie);
    expect(res.status).toBe(200);
    expect((await signIn(t, "brandnew123")).status).toBe(200);
  });
});
