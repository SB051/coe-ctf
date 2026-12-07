import { prisma } from "@coe-ctf/db";
import { Elysia, t } from "elysia";
import { authPlugin } from "../../plugins/auth";
import * as s from "./service";

const admin = { role: ["admin" as const] };
const page = {
  page: t.Optional(t.Numeric({ minimum: 1, default: 1 })),
  pageSize: t.Optional(t.Numeric({ minimum: 1, maximum: 100, default: 20 })),
};
const pg = (q: { page?: number; pageSize?: number }) => ({ page: q.page ?? 1, pageSize: q.pageSize ?? 20 });
const status = t.Union([t.Literal("active"), t.Literal("deleted")]);
const eventType = t.Union([t.Literal("solo"), t.Literal("team")]);
const roleKind = t.Union([t.Literal("competitor"), t.Literal("contributor")]);
const id = t.String({ format: "uuid" });

const eventBody = t.Object({
  code: t.String({ minLength: 1, maxLength: 256 }),
  name: t.String({ minLength: 1, maxLength: 256 }),
  description: t.String({ maxLength: 20000 }),
  type: eventType,
  flagPrefix: t.String({ minLength: 1, maxLength: 64 }),
  status: t.Optional(status),
  publishStartedAt: t.Date(),
  publishEndedAt: t.Date(),
  registerStartedAt: t.Date(),
  registerEndedAt: t.Date(),
  startedAt: t.Date(),
  endedAt: t.Date(),
});
// Signs are enforced by the DB CHECKs and mapped to field errors (service.scoreCheckError).
const scores = {
  firstBloodScore: t.Integer(),
  successScore: t.Integer(),
  hintScore: t.Integer(),
  failScore: t.Integer(),
};

/** Admin side of events (spec play-and-events section 9). Read routes also open to the event's contributors. */
export const adminEventsRoutes = new Elysia({ name: "feature:admin-events" })
  .use(authPlugin)
  .get("/admin/dashboard", () => s.dashboard(), admin)
  .group("/admin/events", (g) =>
    g
      .get("/", ({ user, query }) => s.listEvents(user, { ...query, ...pg(query) }), {
        auth: true,
        query: t.Object({ name: t.Optional(t.String()), type: t.Optional(eventType), status: t.Optional(status), ...page }),
      })
      .post("/", ({ user, body }) => s.createEvent(user, body), { ...admin, body: eventBody })
      .get("/users", ({ query }) => s.searchUsers(query.q), { ...admin, query: t.Object({ q: t.String({ minLength: 1, maxLength: 100 }) }) })
      .get("/:id", ({ user, params }) => s.getEventDetail(user, params.id), { auth: true, params: t.Object({ id }) })
      .put("/:id", ({ user, params, body }) => s.updateEvent(user, params.id, body), { ...admin, params: t.Object({ id }), body: eventBody })

      .get("/:id/challenges", async ({ user, params }) => {
        await s.requireEventAccess(user, params.id);
        return s.listEventChallenges(params.id);
      }, { auth: true, params: t.Object({ id }) })
      .get("/:id/available-challenges", ({ params }) => s.availableChallenges(params.id), { ...admin, params: t.Object({ id }) })
      .post("/:id/challenges", ({ user, params, body }) => s.attachChallenges(user, params.id, body.items), {
        ...admin,
        params: t.Object({ id }),
        body: t.Object({ items: t.Array(t.Object({ challengeId: id, ...scores }), { minItems: 1, maxItems: 200 }) }),
      })
      .put("/:id/challenges/:ecId", ({ user, params, body }) => s.updateEventChallenge(user, params.id, params.ecId, body), {
        ...admin,
        params: t.Object({ id, ecId: id }),
        body: t.Object(scores),
      })
      .delete("/:id/challenges/:ecId", ({ user, params }) => s.removeEventChallenge(user, params.id, params.ecId), {
        ...admin,
        params: t.Object({ id, ecId: id }),
      })

      .get("/:id/roles", async ({ user, params }) => {
        await s.requireEventAccess(user, params.id);
        return s.listRoles(params.id);
      }, { auth: true, params: t.Object({ id }) })
      .post("/:id/roles", ({ user, params, body }) => s.assignRole(user, params.id, body.userId, body.role), {
        ...admin,
        params: t.Object({ id }),
        body: t.Object({ userId: id, role: roleKind }),
      })
      .put("/:id/roles/:roleId", ({ user, params, body }) => s.changeRole(user, params.id, params.roleId, body.role), {
        ...admin,
        params: t.Object({ id, roleId: id }),
        body: t.Object({ role: roleKind }),
      })
      .delete("/:id/roles/:roleId", ({ user, params }) => s.revokeRole(user, params.id, params.roleId), {
        ...admin,
        params: t.Object({ id, roleId: id }),
      })

      .get("/:id/competitors", async ({ user, params }) => {
        await s.requireEventAccess(user, params.id);
        return s.listCompetitors(params.id);
      }, { auth: true, params: t.Object({ id }) })
      .get("/:id/teams", async ({ user, params, query }) => {
        await s.requireEventAccess(user, params.id);
        return s.listTeams({ ...query, eventId: params.id, ...pg(query) });
      }, { auth: true, params: t.Object({ id }), query: t.Object({ status: t.Optional(status), name: t.Optional(t.String()), ...page }) })
      .get("/:id/transactions", async ({ user, params, query }) => {
        await s.requireEventAccess(user, params.id);
        return s.listTransactions(user, params.id, { ...query, ...pg(query) });
      }, {
        auth: true,
        params: t.Object({ id }),
        query: t.Object({
          eventChallengeId: t.Optional(id),
          teamId: t.Optional(id),
          userId: t.Optional(id),
          status: t.Optional(t.Union([t.Literal("first_blood"), t.Literal("success"), t.Literal("fail"), t.Literal("hint")])),
          ...page,
        }),
      })
      .delete("/:id/transactions/:txId", ({ user, params, body }) => s.deleteTransaction(user, params.id, params.txId, body.reason), {
        ...admin,
        params: t.Object({ id, txId: id }),
        body: t.Object({ reason: t.String({ minLength: 3, maxLength: 500, error: "ระบุเหตุผลอย่างน้อย 3 ตัวอักษร" }) }),
      })
      .get("/:id/corrections", ({ params }) => s.listCorrections(params.id), { ...admin, params: t.Object({ id }) }),
  )
  .group("/admin/teams", (g) =>
    g
      .get("/", ({ query }) => s.listTeams({ ...query, ...pg(query) }), {
        ...admin,
        query: t.Object({ eventId: t.Optional(id), name: t.Optional(t.String()), status: t.Optional(status), ...page }),
      })
      .post("/", ({ user, body }) => s.createTeam(user, body.eventId, body.name), {
        ...admin,
        body: t.Object({ eventId: id, name: t.String({ minLength: 1, maxLength: 255 }) }),
      })
      .get("/events", () => prisma.event.findMany({ where: { type: "team" }, select: { id: true, name: true, status: true }, orderBy: { createdAt: "desc" } }), admin)
      .get("/:id", ({ params }) => s.getTeam(params.id), { ...admin, params: t.Object({ id }) })
      .put("/:id", ({ user, params, body }) => s.updateTeam(user, params.id, body), {
        ...admin,
        params: t.Object({ id }),
        body: t.Object({ name: t.String({ minLength: 1, maxLength: 255 }), organizationName: t.Optional(t.String({ maxLength: 255 })) }),
      })
      .delete("/:id", ({ user, params }) => s.setTeamStatus(user, params.id, "deleted"), { ...admin, params: t.Object({ id }) })
      .post("/:id/recover", ({ user, params }) => s.setTeamStatus(user, params.id, "active"), { ...admin, params: t.Object({ id }) })
      .post("/:id/members", ({ user, params, body }) => s.addMember(user, params.id, body.userId), {
        ...admin,
        params: t.Object({ id }),
        body: t.Object({ userId: id }),
      })
      .delete("/:id/members/:userId", ({ params }) => s.removeMember(params.id, params.userId), {
        ...admin,
        params: t.Object({ id, userId: id }),
      }),
  );
