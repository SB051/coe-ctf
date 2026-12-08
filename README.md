# CoE CTF

CTF competitions and security courses for the Computer Engineering department, Prince of Songkla
University. Rewrite of the legacy Flask/MongoDB app
[noppakao](https://github.com/r202-coe-psu/noppakao) (see Credits).

Bun workspaces:

| Path | What |
|---|---|
| `apps/web` | Next.js 16 (App Router, TS strict, Tailwind v4). UI only; talks to the API through a typed Eden Treaty client. |
| `apps/api` | Elysia on Bun. All business logic, DB access, Better Auth, MinIO storage. |
| `packages/db` | Prisma 7 schema (one file per domain in `prisma/schema/`), migrations, seed, generated client. |

Read next: `CONVENTIONS.md` (how to build a feature slice), `DESIGN.md` (design system).

## Requirements

Bun 1.3+, Docker (Postgres 17 + MinIO via `docker-compose.yml`), Node 20+ (Prisma CLI / Next).

## Run (dev)

```sh
cp .env.example .env          # then set BETTER_AUTH_SECRET: openssl rand -base64 32
bun install                   # also generates the Prisma client
bun run dev                   # compose up -> migrate deploy -> seed (idempotent) -> api :3001 + web :3000
```

Open http://localhost:3000 and sign in as `admin` / `$SEED_ADMIN_PASSWORD` (default `admin12345`).
MinIO console: http://localhost:9041 (`coeminio` / `coeminio-secret`). Postgres: `localhost:5442`.
Host ports are offset to avoid clashing with other local stacks.

## Other commands

```sh
bun run typecheck             # every package
bun run lint                  # eslint (web), tsc unused checks (api)
bun run test                  # bun test in db, api, web (db/api tests need compose up + seed)
bun run build                 # next build + bun build of the api
bun run db:migrate            # prisma migrate dev (foundation only; see CONVENTIONS.md raw SQL rules)
bun run db:studio
```

## One origin: how the browser reaches the API

The browser only talks to the Next origin (`APP_URL`, :3000). `apps/web/next.config.ts` rewrites
`/api/*` to Elysia (`API_INTERNAL_URL`, :3001). Better Auth is mounted in Elysia at `/api/auth/*`
with `baseURL = APP_URL`, so its session cookie is a first-party cookie on the Next origin: no
CORS, no cross-site cookies, OAuth callbacks land on `APP_URL/api/auth/callback/<provider>`.
Server components call Elysia directly at `API_INTERNAL_URL`, forwarding the request's `cookie`
header (`apps/web/src/lib/api-server.ts`). In production put both behind the same host the same
way (or keep the Next rewrite); never expose the API on a second public origin without revisiting
cookies.

## Environment

All packages read one root `.env` (Next and Prisma load it explicitly, Bun via `--env-file`).
`apps/api/src/env.ts` validates the API's variables at boot; `apps/web/next.config.ts` fails if
`API_INTERNAL_URL` is missing. See `.env.example` for every variable.

## Credits

CoE CTF is a rewrite of [noppakao](https://github.com/r202-coe-psu/noppakao) by
[r202-coe-psu](https://github.com/r202-coe-psu), the original Flask/MongoDB CTF and course platform
of the department. Its features, scoring rules and data model are the basis of this project, and
`packages/db/scripts/migrate-legacy.ts` imports its data. Thanks to everyone who built and ran it.
