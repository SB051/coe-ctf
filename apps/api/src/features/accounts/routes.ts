import { Elysia, t } from "elysia";
import { authPlugin } from "../../plugins/auth";
import * as svc from "./service";

const orgId = t.Union([t.String({ format: "uuid" }), t.Null()]);

/**
 * Self-service account routes. Sign-up / sign-in / sign-out / Google live in Better Auth (/api/auth/*).
 * There is deliberately no route that changes a password by user id (legacy SEC-1).
 */
export const accountsRoutes = new Elysia({ name: "feature:accounts" })
  .use(authPlugin)
  .get("/profile", ({ user }) => svc.getProfile(user.id), { auth: true })
  .put("/profile", ({ user, body }) => svc.updateProfile(user.id, body), {
    auth: true,
    body: t.Object({
      name: t.String({ maxLength: 300 }),
      firstName: t.String({ maxLength: 200 }),
      lastName: t.String({ maxLength: 200 }),
      phoneNumber: t.String({ maxLength: 20 }),
      organizationId: orgId,
    }),
  })
  .put("/profile/setup", ({ user, body }) => svc.setupProfile(user.id, body), {
    auth: true,
    body: t.Object({ name: t.String({ maxLength: 300 }), organizationId: orgId }),
  })
  .put("/profile/organization", ({ user, body }) => svc.changeOrganization(user.id, body.organizationId), {
    auth: true,
    body: t.Object({ organizationId: t.String({ format: "uuid" }) }),
  })
  .put("/profile/password", ({ user, body, request }) => svc.changePassword(request.headers, user.id, body), {
    auth: true,
    body: t.Object({
      currentPassword: t.Optional(t.String({ maxLength: 128 })),
      newPassword: t.String({ minLength: 8, maxLength: 128 }),
      confirmPassword: t.String({ maxLength: 128 }),
    }),
  })
  .post("/profile/avatar", ({ user, body }) => svc.uploadAvatar(user.id, body.file), {
    auth: true,
    body: t.Object({ file: t.File() }),
  })
  .get("/organizations", () => svc.listOrganizations(), { auth: true })
  // Public: avatars and logos appear on public scoreboards.
  .get("/avatars/:userId", ({ params }) => svc.avatarResponse(params.userId))
  .get("/organizations/:id/logo", ({ params }) => svc.organizationLogoResponse(params.id));
