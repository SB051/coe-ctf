import { treaty } from "@elysiajs/eden";
import type { App } from "@coe-ctf/api";
import { headers } from "next/headers";
import { env } from "@/env";

/**
 * Server Eden client (server components, route handlers, server actions). Forwards the user's cookie.
 * Usage: `const { api } = await serverApi(); const { data, error } = await api.me.get();`
 * The proxy is wrapped in an object on purpose: returning a treaty proxy straight from an async
 * function makes `await` call its `.then`, which Eden turns into a request.
 */
export async function serverApi() {
  const cookie = (await headers()).get("cookie") ?? "";
  return { api: treaty<App>(env.API_INTERNAL_URL, { headers: { cookie } }).api };
}
