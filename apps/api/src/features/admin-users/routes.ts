import { Elysia, t } from "elysia";
import { authPlugin } from "../../plugins/auth";
import * as svc from "./service";

const admin = { role: ["admin" as const] };
const role = t.Union([t.Literal("admin"), t.Literal("staff"), t.Literal("user")]);
const params = t.Object({ id: t.String({ format: "uuid" }) });

const userBody = {
  username: t.String({ minLength: 3, maxLength: 30, pattern: "^[a-zA-Z0-9_.]+$" }),
  name: t.String({ minLength: 1, maxLength: 255 }),
  firstName: t.String({ minLength: 1, maxLength: 128 }),
  lastName: t.String({ minLength: 1, maxLength: 128 }),
  email: t.String({ format: "email", maxLength: 128 }),
  phoneNumber: t.Optional(t.String({ pattern: "^([0-9]{10})?$" })),
  organizationId: t.Optional(t.Union([t.String({ format: "uuid" }), t.Literal(""), t.Null()])),
  roles: t.Array(role, { minItems: 1, uniqueItems: true }),
};

/** Admin user management (legacy views/admin/accounts.py). Every route is admin-only. */
export const adminUsersRoutes = new Elysia({ name: "feature:admin-users", prefix: "/admin/accounts" })
  .use(authPlugin)
  .get("/", ({ query }) => svc.listUsers(query), {
    ...admin,
    query: t.Object({
      search: t.Optional(t.String({ maxLength: 128 })),
      status: t.Optional(t.Union([t.Literal("active"), t.Literal("suspended"), t.Literal("unregistered")])),
      role: t.Optional(role),
      organizationId: t.Optional(t.String({ format: "uuid" })),
      page: t.Optional(t.Integer({ minimum: 1 })),
      pageSize: t.Optional(t.Integer({ minimum: 1, maximum: 100 })),
    }),
  })
  .get("/organizations", () => svc.listOrganizations(), admin)
  .post("/", ({ body }) => svc.createUser(body), {
    ...admin,
    body: t.Object({ ...userBody, password: t.String({ minLength: 8, maxLength: 128 }) }),
  })
  .get("/:id", ({ params }) => svc.getUser(params.id), { ...admin, params })
  .put("/:id", ({ user, params, body }) => svc.updateUser(user.id, params.id, body), { ...admin, params, body: t.Object(userBody) })
  .post("/:id/suspend", ({ user, params }) => svc.suspendUser(user.id, params.id), { ...admin, params })
  .post("/:id/recover", ({ params }) => svc.recoverUser(params.id), { ...admin, params })
  .post("/:id/reset-password", ({ user, params }) => svc.resetPassword(user.id, params.id), { ...admin, params });
