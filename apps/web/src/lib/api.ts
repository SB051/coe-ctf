"use client";
import { treaty } from "@elysiajs/eden";
import type { App } from "@coe-ctf/api";

/** Browser Eden client. Same origin: requests go to /api/* and Next rewrites them to Elysia. */
export const api = treaty<App>(typeof window === "undefined" ? "http://localhost:3000" : window.location.origin, {
  // Cloudflare in front of the site answers an empty-body POST with a bare 400 before it reaches the API.
  fetcher: ((input, init) => {
    if (init?.method !== "POST" || init.body != null) return fetch(input, init);
    const headers = new Headers(init.headers);
    headers.set("content-type", "application/json");
    return fetch(input, { ...init, body: "{}", headers });
  }) as typeof fetch,
}).api;
