import type { UserRole } from "@coe-ctf/db";
import { Elysia } from "elysia";
import { auth } from "../lib/auth";
import { ApiError } from "../lib/errors";

/**
 * Legacy -> new access mapping:
 *   @login_required            -> { auth: true }
 *   @acl.roles_required("admin")-> { role: ["admin"] }
 *   current_user.has_roles(...) -> user.roles.includes(...) inside the handler
 * Per-event permissions (EventRole: competitor/contributor) are checked in feature services, not here.
 */
export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  username: string | null;
  roles: UserRole[];
};

async function currentUser(headers: Headers): Promise<CurrentUser> {
  const session = await auth.api.getSession({ headers });
  if (!session) throw new ApiError(401, "UNAUTHENTICATED", "กรุณาเข้าสู่ระบบก่อน");
  const u = session.user as typeof session.user & { roles?: UserRole[]; username?: string | null; status?: string };
  // Suspended mid-session: treat as signed out from the next request on.
  if (u.status !== "active") throw new ApiError(401, "UNAUTHENTICATED", "กรุณาเข้าสู่ระบบก่อน");
  return { id: u.id, name: u.name, email: u.email, username: u.username ?? null, roles: u.roles ?? [] };
}

export const authPlugin = new Elysia({ name: "auth" })
  // Better Auth owns /api/auth/* (sign-in, sign-up, sign-out, OAuth callbacks, get-session).
  .all("/api/auth/*", ({ request }) => auth.handler(request), { detail: { hide: true } })
  .macro({
    /** requireUser: `{ auth: true }` -> handler receives `user` */
    auth: {
      async resolve({ request }) {
        return { user: await currentUser(request.headers) };
      },
    },
    /** requireRole: `{ role: ["admin"] }` -> 401 if signed out, 403 if no listed role */
    role: (roles: UserRole[]) => ({
      async resolve({ request }) {
        const user = await currentUser(request.headers);
        if (!roles.some((r) => user.roles.includes(r)))
          throw new ApiError(403, "FORBIDDEN", "คุณไม่มีสิทธิ์ทำรายการนี้");
        return { user };
      },
    }),
  });
