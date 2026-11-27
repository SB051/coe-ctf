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
  .get(
    "/me",
    async ({ user }) => {
      const [u, contributor] = await Promise.all([
        prisma.user.findUniqueOrThrow({ where: { id: user.id }, select: { mustChangePassword: true } }),
        prisma.eventRole.findFirst({ where: { userId: user.id, role: "contributor", status: "active" }, select: { id: true } }),
      ]);
      // Layouts use these: forced password change redirect, contributor nav link.
      return { ...user, mustChangePassword: u.mustChangePassword, isContributor: !!contributor };
    },
    { auth: true },
  )
  .get("/admin/ping", ({ user }) => ({ ok: true, by: user.username }), { role: ["admin"] });
