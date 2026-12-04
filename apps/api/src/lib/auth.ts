import { prisma } from "@coe-ctf/db";
import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { username } from "better-auth/plugins";
import { env } from "../env";

const google =
  env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET
    ? {
        google: {
          clientId: env.GOOGLE_CLIENT_ID,
          clientSecret: env.GOOGLE_CLIENT_SECRET,
          // name = display name: left empty so a new Google user picks a unique one on /setup.
          mapProfileToUser: (p: { given_name?: string; family_name?: string }) => ({
            name: "",
            firstName: p.given_name ?? "",
            lastName: p.family_name ?? "",
          }),
        },
      }
    : {};

/** Unverified Google emails are refused for sign-up, linking and sign-in (legacy SEC-6). */
export function googleEmailRule(providerId: string | undefined, emailVerified: unknown) {
  if (providerId === "google" && emailVerified !== true)
    return { error: "GOOGLE_EMAIL_NOT_VERIFIED", errorDescription: "Google email is not verified" };
}

/** Display names are unique (case-insensitive) from sign-up on. Empty = chosen later on /setup. */
async function displayNameRule(action: string, name: unknown) {
  if (action !== "create-user" || typeof name !== "string" || !name.trim()) return;
  const taken = await prisma.user.findFirst({ where: { name: { equals: name.trim(), mode: "insensitive" } }, select: { id: true } });
  if (taken) return { error: "DISPLAY_NAME_TAKEN", errorDescription: "Display name is taken" };
}

export const auth = betterAuth({
  appName: "CoE CTF",
  // The browser only ever talks to the Next origin; Next rewrites /api/* to this service.
  baseURL: env.APP_URL,
  basePath: "/api/auth",
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_URL],
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  advanced: { database: { generateId: "uuid" } },
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // Bun.password: argon2id for new hashes; verify() also accepts legacy bcrypt ($2b$) hashes
    // migrated from Mongo. shortcut: Werkzeug pbkdf2 hashes are not verifiable, those users reset.
    password: {
      hash: (password) => Bun.password.hash(password),
      verify: ({ hash, password }) => Bun.password.verify(password, hash).catch(() => false),
    },
  },
  socialProviders: google,
  account: {
    // Owner decision: signing in with Google never attaches itself to an existing account with the
    // same email. The user signs in with their password, then links Google from /profile
    // (linkSocial, which still requires Google's email_verified). Local emails are never verified (no mail).
    accountLinking: { disableImplicitLinking: true, requireLocalEmailVerified: false },
  },
  // Profile edits go through /api/profile (display-name uniqueness, phone rules); block the bypass.
  disabledPaths: ["/update-user"],
  user: {
    validateUserInfo: ({ user, source }) => googleEmailRule(source.oauth?.providerId, user.emailVerified) ?? displayNameRule(source.action, user.name),
    additionalFields: {
      firstName: { type: "string", required: false, defaultValue: "" },
      lastName: { type: "string", required: false, defaultValue: "" },
      roles: { type: "string[]", input: false },
      status: { type: "string", input: false },
      mustChangePassword: { type: "boolean", input: false },
    },
  },
  plugins: [
    username({
      // Legacy usernames (spaces, symbols, emails, up to 64 chars) were migrated as-is, so sign-in must accept them.
      usernameValidator: (u) => !/[\u0000-\u001f]/.test(u),
      minUsernameLength: 1,
      maxUsernameLength: 64,
    }),
  ],
  databaseHooks: {
    session: {
      create: {
        // Suspended / unregistered accounts cannot sign in (legacy login view).
        before: async (session) => {
          const u = await prisma.user.findUnique({ where: { id: session.userId }, select: { status: true } });
          if (u?.status !== "active") return false;
        },
        after: async (session) => {
          await prisma.user.update({ where: { id: session.userId }, data: { lastLoginAt: new Date() } });
        },
      },
    },
  },
});

export type AuthSession = typeof auth.$Infer.Session;
