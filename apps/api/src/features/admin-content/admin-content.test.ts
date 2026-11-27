import { beforeAll, describe, expect, test } from "bun:test";
import { prisma } from "@coe-ctf/db";
import { app } from "../../app";
import { isCorrectAnswer } from "../../lib/answers";
import { canAccessChallenge, paging } from "./service";
import { IMAGE_MAX_BYTES, sniffImage } from "./upload";

// Integration: needs the docker Postgres (migrated + seeded) and MinIO.
const tag = `ac${Date.now()}`;
const url = (p: string) => `http://localhost/api${p}`;
const origin = process.env.APP_URL!;
const cookieOf = (res: Response) => res.headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");
let adminCookie = "";
let userCookie = "";
let userId = "";

async function call(method: string, path: string, opts: { cookie?: string; json?: unknown; form?: FormData } = {}) {
  const headers: Record<string, string> = { origin, cookie: opts.cookie ?? "" };
  let body: BodyInit | undefined;
  if (opts.json !== undefined) {
    headers["content-type"] = "application/json";
    body = JSON.stringify(opts.json);
  } else if (opts.form) body = opts.form;
  const res = await app.handle(new Request(url(path), { method, headers, body }));
  const text = await res.text();
  let data: any = text;
  try {
    data = JSON.parse(text);
  } catch {}
  return { status: res.status, data, headers: res.headers };
}
const asAdmin = (m: string, p: string, o: { json?: unknown; form?: FormData } = {}) => call(m, p, { ...o, cookie: adminCookie });
const asUser = (m: string, p: string, o: { json?: unknown; form?: FormData } = {}) => call(m, p, { ...o, cookie: userCookie });

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const form = (fields: Record<string, string | File | File[]>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) f.append(k, x);
  return f;
};

beforeAll(async () => {
  const a = await app.handle(
    new Request(url("/auth/sign-in/username"), {
      method: "POST", headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ username: "admin", password: process.env.SEED_ADMIN_PASSWORD }),
    }),
  );
  adminCookie = cookieOf(a);
  const u = await app.handle(
    new Request(url("/auth/sign-up/email"), {
      method: "POST", headers: { "content-type": "application/json", origin },
      body: JSON.stringify({ email: `${tag}@test.local`, password: "password123", name: tag, username: tag }),
    }),
  );
  userCookie = cookieOf(u);
  userId = (await u.json()).user.id;
});

describe("pure helpers", () => {
  test("sniffImage accepts only real image magic bytes", () => {
    expect(sniffImage(PNG)).toBe("image/png");
    expect(sniffImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(sniffImage(new TextEncoder().encode("GIF89a...."))).toBe("image/gif");
    expect(sniffImage(new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 "))).toBe("image/webp");
    expect(sniffImage(new TextEncoder().encode("<html><script>alert(1)</script>"))).toBeNull();
    expect(sniffImage(new TextEncoder().encode("BM...."))).toBeNull(); // bmp
  });

  test("paging clamps garbage (PAG-T3)", () => {
    expect(paging({ page: "abc" }).page).toBe(1);
    expect(paging({ page: "0" }).page).toBe(1);
    expect(paging({ page: "3", pageSize: "500" })).toMatchObject({ page: 3, pageSize: 100, skip: 200 });
  });

  test("answer check (CH-T3, CH-T4)", () => {
    const flag = { answer: "abc", answerType: "flag" as const };
    expect(isCorrectAnswer(flag, "flag{abc}")).toBe(true);
    expect(isCorrectAnswer(flag, "flag{ABC}")).toBe(false);
    expect(isCorrectAnswer(flag, "psu{abc}", "psu")).toBe(true);
    const plain = { answer: "42", answerType: "plaintext" as const };
    expect(isCorrectAnswer(plain, "42")).toBe(true);
    expect(isCorrectAnswer(plain, " 42\n")).toBe(true); // submission is trimmed (PO decision)
    expect(isCorrectAnswer(plain, "4 2")).toBe(false);
  });
});

describe("permissions (PERM-T1, CH-T5, CH-T6, MED-T1)", () => {
  const someId = "00000000-0000-4000-8000-000000000000";
  const routes: Array<[string, string, { json?: unknown }?]> = [
    ["GET", "/admin/categories"],
    ["GET", "/admin/categories/options"],
    ["POST", "/admin/categories", { json: { name: "x" } }],
    ["PUT", `/admin/categories/${someId}`, { json: { name: "x" } }],
    ["DELETE", `/admin/categories/${someId}`],
    ["POST", `/admin/categories/${someId}/recover`],
    ["GET", "/admin/challenges"],
    ["GET", `/admin/challenges/${someId}`],
    ["POST", "/admin/challenges", { json: { name: "x", categoryId: someId, answer: "a", answerType: "flag" } }],
    ["PUT", `/admin/challenges/${someId}`, { json: { name: "x", categoryId: someId, answer: "a", answerType: "flag" } }],
    ["DELETE", `/admin/challenges/${someId}`],
    ["POST", `/admin/challenges/${someId}/recover`],
    ["POST", `/admin/challenges/${someId}/check`, { json: { answer: "a" } }],
    ["DELETE", `/admin/challenges/${someId}/files/${someId}`],
    ["GET", "/admin/media"],
    ["DELETE", `/admin/media/${someId}`],
    ["GET", "/admin/organizations"],
    ["GET", `/admin/organizations/${someId}`],
    ["DELETE", `/admin/organizations/${someId}`],
    ["POST", `/admin/organizations/${someId}/recover`],
  ];
  for (const [m, p, o] of routes) {
    test(`${m} ${p}: anonymous 401, user 403`, async () => {
      expect((await call(m, p, o)).status).toBe(401);
      const r = await asUser(m, p, o);
      expect(r.status).toBe(403);
      expect(r.data.error.code).toBe("FORBIDDEN");
    });
  }
  test("multipart uploads refused for non-admin", async () => {
    expect((await asUser("POST", "/admin/media", { form: form({ image: new File([PNG], "a.png") }) })).status).toBe(403);
    expect((await asUser("POST", `/admin/challenges/${someId}/files`, { form: form({ files: new File(["x"], "a.txt") }) })).status).toBe(403);
    expect((await asUser("POST", "/admin/organizations", { form: form({ name: "PSU1" }) })).status).toBe(403);
  });
  test("challenge file download requires login", async () => {
    expect((await call("GET", `/challenge-files/${someId}/download`)).status).toBe(401);
  });
});

describe("categories", () => {
  let webId = "";
  test("CAT-T1 create sets audit fields", async () => {
    const r = await asAdmin("POST", "/admin/categories", { json: { name: `${tag}Web` } });
    expect(r.status).toBe(200);
    webId = r.data.id;
    const row = await prisma.category.findUniqueOrThrow({ where: { id: webId } });
    expect(row.status).toBe("active");
    expect(row.createdById).toBeTruthy();
    expect(row.createdById).toBe(row.updatedById);
  });
  test("CAT-T2 duplicate (case-insensitive, trimmed) is a friendly 409", async () => {
    const r = await asAdmin("POST", "/admin/categories", { json: { name: `  ${tag}WEB ` } });
    expect(r.status).toBe(409);
    expect(r.data.error.code).toBe("CATEGORY_EXISTS");
  });
  test("CAT-T3 51 chars is a validation error", async () => {
    expect((await asAdmin("POST", "/admin/categories", { json: { name: "x".repeat(51) } })).status).toBe(422);
  });
  test("CAT-T4/5/6 filter, delete, recover", async () => {
    const pwn = (await asAdmin("POST", "/admin/categories", { json: { name: `${tag}Pwn` } })).data.id;
    expect((await asAdmin("DELETE", `/admin/categories/${pwn}`)).data.status).toBe("deleted");
    const deleted = await asAdmin("GET", `/admin/categories?status=deleted&name=${tag}`);
    expect(deleted.data.items.map((c: any) => c.id)).toEqual([pwn]);
    const byName = await asAdmin("GET", `/admin/categories?name=${tag}we`);
    expect(byName.data.items.map((c: any) => c.id)).toEqual([webId]);
    const all = await asAdmin("GET", `/admin/categories?name=${tag}`);
    expect(all.data.items.map((c: any) => c.status)).toEqual(["active", "deleted"]);
    expect(all.data).toMatchObject({ total: 2, page: 1, pageSize: 20 });
    const opts = await asAdmin("GET", "/admin/categories/options");
    expect(opts.data.some((c: any) => c.id === pwn)).toBe(false);
    expect((await asAdmin("POST", `/admin/categories/${pwn}/recover`)).data.status).toBe("active");
  });
  test("rename + unknown id 404", async () => {
    expect((await asAdmin("PUT", `/admin/categories/${webId}`, { json: { name: `${tag}Web2` } })).data.name).toBe(`${tag}Web2`);
    expect((await asAdmin("DELETE", "/admin/categories/00000000-0000-4000-8000-000000000000")).status).toBe(404);
    expect((await asAdmin("DELETE", "/admin/categories/not-a-uuid")).status).toBe(422);
  });
});

describe("challenges + files", () => {
  let catId = "";
  let chId = "";
  beforeAll(async () => {
    catId = (await asAdmin("POST", "/admin/categories", { json: { name: `${tag}Crypto` } })).data.id;
  });

  test("CH-T1 create with two files", async () => {
    const r = await asAdmin("POST", "/admin/challenges", {
      form: form({
        name: `${tag} sql injection`, categoryId: catId, answer: "abc", answerType: "flag", hardLevel: "easy",
        files: [new File(["hello"], "a.txt"), new File(["<script>alert(1)</script>"], "evil.html", { type: "text/html" })],
      }),
    });
    expect(r.status).toBe(200);
    chId = r.data.id;
    expect(r.data.answer).toBe("abc");
    expect(r.data.resources.map((f: any) => f.fileName)).toEqual(["a.txt", "evil.html"]);
    const rows = await prisma.challengeResource.findMany({ where: { challengeId: chId } });
    expect(rows.every((x) => x.contentType === "application/octet-stream" && x.status === "active")).toBe(true);
  });

  test("CH-T2 limits", async () => {
    const base = { categoryId: catId, answerType: "flag" };
    expect((await asAdmin("POST", "/admin/challenges", { json: { ...base, name: "x", answer: "a".repeat(513) } })).status).toBe(422);
    expect((await asAdmin("POST", "/admin/challenges", { json: { ...base, name: "x".repeat(257), answer: "a" } })).status).toBe(422);
  });

  test("deleted category cannot be chosen", async () => {
    const dead = (await asAdmin("POST", "/admin/categories", { json: { name: `${tag}Dead` } })).data.id;
    await asAdmin("DELETE", `/admin/categories/${dead}`);
    const r = await asAdmin("POST", "/admin/challenges", { json: { name: "x", categoryId: dead, answer: "a", answerType: "flag" } });
    expect(r.status).toBe(422);
  });

  test("CH-T3 admin preview check via POST", async () => {
    expect((await asAdmin("POST", `/admin/challenges/${chId}/check`, { json: { answer: "flag{abc}" } })).data).toEqual({ correct: true });
    expect((await asAdmin("POST", `/admin/challenges/${chId}/check`, { json: { answer: "flag{ABC}" } })).data).toEqual({ correct: false });
    expect((await asAdmin("POST", `/admin/challenges/${chId}/check`, { json: { answer: "psu{abc}", flagPrefix: "psu" } })).data).toEqual({ correct: true });
  });

  test("CH-T5 lists never carry the answer", async () => {
    const r = await asAdmin("GET", `/admin/challenges?search=${tag}`);
    expect(JSON.stringify(r.data)).not.toContain('"answer"');
  });

  test("CH-T7 search + category filter, used-categories dropdown", async () => {
    const r = await asAdmin("GET", `/admin/challenges?search=${tag.toUpperCase()} SQL&category=${catId}`);
    expect(r.data.items.map((c: any) => c.id)).toEqual([chId]);
    expect(r.data.items[0]._count.resources).toBe(2);
    const cats = await asAdmin("GET", "/admin/challenges/categories");
    expect(cats.data.some((c: any) => c.id === catId)).toBe(true);
  });

  test("CH-T8 edit keeps files, new file is added", async () => {
    const body = { name: `${tag} sql injection 2`, categoryId: catId, answer: "abc", answerType: "plaintext" };
    expect((await asAdmin("PUT", `/admin/challenges/${chId}`, { json: body })).data.resources).toHaveLength(2);
    const r = await asAdmin("PUT", `/admin/challenges/${chId}`, { form: form({ ...body, files: new File(["c"], "c.bin") }) });
    expect(r.data.resources).toHaveLength(3);
    expect(r.data.answerType).toBe("plaintext");
  });

  test("CF-T1 upload page adds files; empty part ignored", async () => {
    const r = await asAdmin("POST", `/admin/challenges/${chId}/files`, { form: form({ files: [new File(["1"], "d.zip"), new File(["22"], "e.zip")] }) });
    expect(r.data.map((f: any) => [f.fileName, f.size])).toEqual([["d.zip", 1], ["e.zip", 2]]);
  });

  test("challenge file size cap is enforced", async () => {
    const big = new File([new Uint8Array(50 * 1024 * 1024 + 1)], "big.bin");
    const r = await asAdmin("POST", `/admin/challenges/${chId}/files`, { form: form({ files: big }) });
    expect(r.status).toBe(413);
    expect(r.data.error.code).toBe("FILE_TOO_LARGE");
  });

  test("CF-T2/T3/T5/T6 delete scoping, deleted file 404, admin download is an attachment", async () => {
    const { resources } = (await asAdmin("GET", `/admin/challenges/${chId}`)).data;
    const evil = resources.find((f: any) => f.fileName === "evil.html");
    const other = (await asAdmin("POST", "/admin/challenges", { json: { name: `${tag} other`, categoryId: catId, answer: "a", answerType: "flag" } })).data.id;
    expect((await asAdmin("DELETE", `/admin/challenges/${other}/files/${evil.id}`)).status).toBe(404);

    const dl = await asAdmin("GET", `/challenge-files/${evil.id}/download`);
    expect(dl.status).toBe(302);
    const file = await fetch(dl.headers.get("location")!);
    expect(file.headers.get("content-type")).toBe("application/octet-stream");
    expect(file.headers.get("content-disposition")).toStartWith("attachment");
    expect(file.headers.get("x-content-type-options")).toBe("nosniff");
    expect(await file.text()).toContain("<script>");

    expect((await asAdmin("DELETE", `/admin/challenges/${chId}/files/${evil.id}`)).data.status).toBe("deleted");
    expect((await asAdmin("GET", `/challenge-files/${evil.id}/download`)).status).toBe(404);
    expect((await asAdmin("GET", `/admin/challenges/${chId}`)).data.resources.some((f: any) => f.id === evil.id)).toBe(false);
  });

  test("CF-T4 player access follows event membership", async () => {
    const res = await prisma.challengeResource.findFirstOrThrow({ where: { challengeId: chId, status: "active" } });
    const dl = () => asUser("GET", `/challenge-files/${res.id}/download`);
    expect((await dl()).status).toBe(403); // challenge not in any event

    const now = Date.now();
    const d = (h: number) => new Date(now + h * 3600_000);
    const mk = (code: string, startedAt: Date, type: "solo" | "team" = "solo") =>
      prisma.event.create({
        data: {
          code, name: code, flagPrefix: "T", type, startedAt, endedAt: d(48),
          registerStartedAt: d(-48), registerEndedAt: d(48), publishStartedAt: d(-48), publishEndedAt: d(48),
        },
      });
    const future = await mk(`${tag}-future`, d(24));
    await prisma.eventChallenge.create({ data: { eventId: future.id, challengeId: chId } });
    await prisma.eventRole.create({ data: { eventId: future.id, userId } });
    expect((await dl()).status).toBe(403); // not started

    const live = await mk(`${tag}-live`, d(-1));
    const ec = await prisma.eventChallenge.create({ data: { eventId: live.id, challengeId: chId } });
    expect((await dl()).status).toBe(403); // not joined
    await prisma.eventRole.create({ data: { eventId: live.id, userId } });
    expect((await dl()).status).toBe(302);
    expect((await asUser("GET", `/challenge-files/${res.id}/download?eventId=${future.id}`)).status).toBe(403);

    await prisma.eventChallenge.update({ where: { id: ec.id }, data: { status: "deleted" } });
    expect((await dl()).status).toBe(403); // event challenge inactive

    const team = await mk(`${tag}-team`, d(-1), "team");
    await prisma.eventChallenge.create({ data: { eventId: team.id, challengeId: chId } });
    expect(await canAccessChallenge({ id: userId, roles: ["user"] }, chId, { eventId: team.id })).toBe(false);
    const t = await prisma.team.create({ data: { eventId: team.id, name: tag } });
    await prisma.teamMember.create({ data: { teamId: t.id, eventId: team.id, userId } });
    expect(await canAccessChallenge({ id: userId, roles: ["user"] }, chId, { eventId: team.id })).toBe(false); // team but no event role
    await prisma.eventRole.create({ data: { eventId: team.id, userId } });
    expect(await canAccessChallenge({ id: userId, roles: ["user"] }, chId, { eventId: team.id })).toBe(true);

    await asAdmin("DELETE", `/admin/challenges/${chId}`);
    expect(await canAccessChallenge({ id: userId, roles: ["user"] }, chId)).toBe(false); // challenge deleted
    expect(await canAccessChallenge({ id: "x", roles: ["admin"] }, chId)).toBe(true);
    expect((await asAdmin("POST", `/admin/challenges/${chId}/recover`)).data.status).toBe("active");
  });
});

describe("media", () => {
  test("MED-T2 oversize and fake images are refused", async () => {
    const big = new Uint8Array(IMAGE_MAX_BYTES + 1);
    big.set(PNG);
    expect((await asAdmin("POST", "/admin/media", { form: form({ image: new File([big], "big.png") }) })).status).toBe(413);
    const fake = await asAdmin("POST", "/admin/media", {
      form: form({ image: new File(["<html><script>alert(1)</script>"], "x.png", { type: "image/png" }) }),
    });
    expect(fake.status).toBe(415);
    expect(fake.data.error.code).toBe("UNSUPPORTED_FILE_TYPE");
  });

  test("MED-T2/T3 png upload -> public url serves the image; wrong name 404; delete/recover", async () => {
    const name = `${tag} รูป.png`;
    const r = await asAdmin("POST", "/admin/media", { form: form({ image: new File([PNG], name, { type: "text/html" }) }) });
    expect(r.status).toBe(200);
    expect(r.data.contentType).toBe("image/png");
    const pub = await call("GET", r.data.url.replace("/api", ""));
    expect(pub.status).toBe(302);
    const img = await fetch(pub.headers.get("location")!);
    expect(img.headers.get("content-type")).toBe("image/png");
    expect(img.headers.get("x-content-type-options")).toBe("nosniff");
    expect((await call("GET", `/media/${r.data.id}/other.png`)).status).toBe(404);

    const list = await asAdmin("GET", `/admin/media?search=${tag}`);
    expect(list.data.items[0].id).toBe(r.data.id);
    await asAdmin("DELETE", `/admin/media/${r.data.id}`);
    expect((await call("GET", r.data.url.replace("/api", ""))).status).toBe(404);
    expect((await asAdmin("POST", `/admin/media/${r.data.id}/recover`)).data.status).toBe("active");
  });
});

describe("organizations", () => {
  let orgId = "";
  test("ADM-ORG-T1 name length", async () => {
    expect((await asAdmin("POST", "/admin/organizations", { form: form({ name: "abc" }) })).status).toBe(422);
    const r = await asAdmin("POST", "/admin/organizations", { form: form({ name: `PSU1 ${tag}`, description: "มหาวิทยาลัย" }) });
    expect(r.status).toBe(200);
    expect(r.data.logoUrl).toBeNull();
    orgId = r.data.id;
    expect((await call("GET", `/organizations/${orgId}/logo`)).status).toBe(404);
  });

  test("ADM-ORG-T2 non-image logo refused, org not created", async () => {
    const r = await asAdmin("POST", "/admin/organizations", { form: form({ name: `bmp ${tag}`, image: new File(["BM...."], "logo.bmp") }) });
    expect(r.status).toBe(415);
    expect(await prisma.organization.count({ where: { name: `bmp ${tag}` } })).toBe(0);
  });

  test("ADM-ORG-T3 edit with new logo replaces it and sets updated_by", async () => {
    const r = await asAdmin("PUT", `/admin/organizations/${orgId}`, { form: form({ name: `PSU1 ${tag}`, image: new File([PNG], "logo.png") }) });
    expect(r.data.logoUrl).toContain(`/api/organizations/${orgId}/logo`);
    const row = await prisma.organization.findUniqueOrThrow({ where: { id: orgId } });
    expect(row.updatedById).toBeTruthy();
    expect((await call("GET", `/organizations/${orgId}/logo`)).status).toBe(200); // served by the accounts slice
  });

  test("ADM-ORG-T4 search + delete/recover", async () => {
    const r = await asAdmin("GET", `/admin/organizations?name=psu1 ${tag.toUpperCase()}`);
    expect(r.data.items.map((o: any) => o.id)).toEqual([orgId]);
    await asAdmin("DELETE", `/admin/organizations/${orgId}`);
    expect((await asAdmin("GET", `/admin/organizations?name=${tag}&status=active`)).data.total).toBe(0);
    expect((await asAdmin("POST", `/admin/organizations/${orgId}/recover`)).data.status).toBe("active");
  });
});
