import { prisma } from "@coe-ctf/db";
import { Elysia } from "elysia";
import { authPlugin } from "../../plugins/auth";

/** Reference feature: shows the public / signed-in / admin patterns slice agents copy. */
export const systemRoutes = new Elysia({ name: "feature:system" })
  .use(authPlugin)
  .get("/health", async () => {
    await prisma.$queryRaw`SELECT 1`;
    return { ok: true };
  })
  .get("/me", ({ user }) => user, { auth: true })
  .get("/admin/ping", ({ user }) => ({ ok: true, by: user.username }), { role: ["admin"] });
