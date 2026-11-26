"use client";
import { treaty } from "@elysiajs/eden";
import type { App } from "@coe-ctf/api";

/** Browser Eden client. Same origin: requests go to /api/* and Next rewrites them to Elysia. */
export const api = treaty<App>(typeof window === "undefined" ? "http://localhost:3000" : window.location.origin).api;
