"use client";
import { usernameClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

/** Same-origin: talks to /api/auth/* on the Next origin (rewritten to Elysia). */
export const authClient = createAuthClient({ plugins: [usernameClient()] });
