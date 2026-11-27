import { Elysia, t } from "elysia";
import { authPlugin } from "../../plugins/auth";
import * as svc from "./service";

const admin = { role: ["admin" as const] };
const idParams = t.Object({ id: t.String({ format: "uuid" }) });
const statusQ = t.Optional(t.Union([t.Literal(""), t.Literal("active"), t.Literal("deleted")]));
const pageQ = { page: t.Optional(t.String()), pageSize: t.Optional(t.String()) };
const files = (f: File | File[] | undefined) => [f ?? []].flat().filter((x) => x.size > 0 || x.name);

const challengeBody = t.Object({
  name: t.String({ minLength: 1, maxLength: 256 }),
  description: t.Optional(t.String({ maxLength: 20000 })),
  categoryId: t.String({ format: "uuid" }),
  hardLevel: t.Optional(t.Union([t.Literal(""), t.Literal("easy"), t.Literal("medium"), t.Literal("hard")])),
  hint: t.Optional(t.String({ maxLength: 5000 })),
  answer: t.String({ minLength: 1, maxLength: 512 }),
  answerType: t.Union([t.Literal("flag"), t.Literal("plaintext")]),
  challengeUrl: t.Optional(t.String({ maxLength: 2048 })),
  files: t.Optional(t.Files()),
});

const orgBody = t.Object({
  name: t.String({ minLength: 4, maxLength: 255 }),
  description: t.Optional(t.String({ maxLength: 5000 })),
  province: t.Optional(t.String({ maxLength: 255 })),
  image: t.Optional(t.File()),
});

/**
 * Admin content: categories, challenge bank + files, media library, organizations.
 * Admin-only except: challenge file download (signed in + challenge access), public media and org logo images.
 */
export const adminContentRoutes = new Elysia({ name: "feature:admin-content" })
  .use(authPlugin)
  // ----- categories -----
  .get("/admin/categories", ({ query }) => svc.listCategories(query), {
    ...admin, query: t.Object({ name: t.Optional(t.String()), status: statusQ, ...pageQ }),
  })
  .get("/admin/categories/options", () => svc.categoryOptions(), admin)
  .post("/admin/categories", ({ body, user }) => svc.createCategory(body.name, user), {
    ...admin, body: t.Object({ name: t.String({ minLength: 1, maxLength: 50 }) }),
  })
  .put("/admin/categories/:id", ({ params, body, user }) => svc.updateCategory(params.id, body.name, user), {
    ...admin, params: idParams, body: t.Object({ name: t.String({ minLength: 1, maxLength: 50 }) }),
  })
  .delete("/admin/categories/:id", ({ params, user }) => svc.setCategoryStatus(params.id, "deleted", user), { ...admin, params: idParams })
  .post("/admin/categories/:id/recover", ({ params, user }) => svc.setCategoryStatus(params.id, "active", user), { ...admin, params: idParams })
  // ----- challenges -----
  .get("/admin/challenges", ({ query }) => svc.listChallenges(query), {
    ...admin,
    query: t.Object({ search: t.Optional(t.String()), category: t.Optional(t.String({ format: "uuid" })), status: statusQ, ...pageQ }),
  })
  .get("/admin/challenges/categories", () => svc.usedCategories(), admin)
  .get("/admin/challenges/:id", ({ params }) => svc.getChallenge(params.id), { ...admin, params: idParams })
  .post("/admin/challenges", ({ body: { files: f, ...input }, user }) => svc.createChallenge(input, files(f), user), {
    ...admin, body: challengeBody,
  })
  .put("/admin/challenges/:id", ({ params, body: { files: f, ...input }, user }) => svc.updateChallenge(params.id, input, files(f), user), {
    ...admin, params: idParams, body: challengeBody,
  })
  .delete("/admin/challenges/:id", ({ params, user }) => svc.setChallengeStatus(params.id, "deleted", user), { ...admin, params: idParams })
  .post("/admin/challenges/:id/recover", ({ params, user }) => svc.setChallengeStatus(params.id, "active", user), { ...admin, params: idParams })
  .post("/admin/challenges/:id/check", ({ params, body }) => svc.checkChallengeAnswer(params.id, body.answer, body.flagPrefix), {
    ...admin, params: idParams,
    body: t.Object({ answer: t.String({ maxLength: 1024 }), flagPrefix: t.Optional(t.String({ maxLength: 64 })) }),
  })
  .post("/admin/challenges/:id/files", ({ params, body, user }) => svc.addChallengeFiles(params.id, files(body.files), user), {
    ...admin, params: idParams, body: t.Object({ files: t.Files() }),
  })
  .delete("/admin/challenges/:id/files/:fileId", ({ params, user }) => svc.deleteChallengeFile(params.id, params.fileId, user), {
    ...admin, params: t.Object({ id: t.String({ format: "uuid" }), fileId: t.String({ format: "uuid" }) }),
  })
  .get(
    "/challenge-files/:id/download",
    async ({ params, query, user, redirect }) => redirect(await svc.challengeFileDownloadUrl(user, params.id, query.eventId), 302),
    { auth: true, params: idParams, query: t.Object({ eventId: t.Optional(t.String({ format: "uuid" })) }) },
  )
  // ----- media library -----
  .get("/admin/media", ({ query }) => svc.listMedia(query), {
    ...admin, query: t.Object({ search: t.Optional(t.String()), status: statusQ, ...pageQ }),
  })
  .post(
    "/admin/media",
    ({ body, user, request }) =>
      svc.uploadMedia(body.image, user, request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "0.0.0.0"),
    { ...admin, body: t.Object({ image: t.File() }) },
  )
  .delete("/admin/media/:id", ({ params }) => svc.setMediaStatus(params.id, "deleted"), { ...admin, params: idParams })
  .post("/admin/media/:id/recover", ({ params }) => svc.setMediaStatus(params.id, "active"), { ...admin, params: idParams })
  .get("/media/:id/:name", async ({ params, redirect }) => redirect(await svc.mediaSignedUrl(params.id, params.name), 302), {
    params: t.Object({ id: t.String({ format: "uuid" }), name: t.String() }),
  })
  // ----- organizations -----
  .get("/admin/organizations", ({ query }) => svc.listOrganizations(query), {
    ...admin, query: t.Object({ name: t.Optional(t.String()), status: statusQ, ...pageQ }),
  })
  .get("/admin/organizations/:id", ({ params }) => svc.getOrganization(params.id), { ...admin, params: idParams })
  .post("/admin/organizations", ({ body: { image, ...input }, user }) => svc.createOrganization(input, image, user), {
    ...admin, body: orgBody,
  })
  .put("/admin/organizations/:id", ({ params, body: { image, ...input }, user }) => svc.updateOrganization(params.id, input, image, user), {
    ...admin, params: idParams, body: orgBody,
  })
  .delete("/admin/organizations/:id", ({ params, user }) => svc.setOrganizationStatus(params.id, "deleted", user), { ...admin, params: idParams })
  .post("/admin/organizations/:id/recover", ({ params, user }) => svc.setOrganizationStatus(params.id, "active", user), { ...admin, params: idParams })
  .get("/organizations/:id/logo", async ({ params, redirect }) => redirect(await svc.organizationLogoSignedUrl(params.id), 302), {
    params: idParams,
  });
