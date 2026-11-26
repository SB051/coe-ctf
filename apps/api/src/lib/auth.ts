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
          mapProfileToUser: (p: { given_name?: string; family_name?: string }) => ({
            firstName: p.given_name ?? "",
            lastName: p.family_name ?? "",
          }),
        },
      }
    : {};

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
  user: {
    additionalFields: {
      firstName: { type: "string", required: false, defaultValue: "" },
      lastName: { type: "string", required: false, defaultValue: "" },
      roles: { type: "string[]", input: false },
      status: { type: "string", input: false },
    },
  },
  plugins: [username()],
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
