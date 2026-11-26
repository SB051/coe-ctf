import { redirect } from "next/navigation";
import { cache } from "react";
import { serverApi } from "./api-server";

export type SessionUser = NonNullable<Awaited<ReturnType<typeof getSession>>>;
type Role = SessionUser["roles"][number];

/** Current user or null. Deduped per request (layout + page share one call). */
export const getSession = cache(async () => {
  const { api } = await serverApi();
  const { data } = await api.me.get();
  return data ?? null;
});

export async function requireUser(next = "/home") {
  const user = await getSession();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export async function requireRole(roles: Role[], next = "/admin") {
  const user = await requireUser(next);
  if (!roles.some((r) => user.roles.includes(r))) redirect("/home");
  return user;
}
