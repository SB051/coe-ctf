# One image for api, web build, and migrate/seed. Build from repo root.
FROM oven/bun:1.3.14 AS base
WORKDIR /app
COPY package.json bun.lock tsconfig.base.json ./
COPY apps/api/package.json apps/api/package.json
COPY apps/web/package.json apps/web/package.json
COPY packages/db/package.json packages/db/package.json
COPY packages/db/prisma packages/db/prisma
COPY packages/db/prisma.config.ts packages/db/prisma.config.ts
COPY packages/db/src packages/db/src
# postinstall runs `prisma generate`; schema needs no live DB
RUN DATABASE_URL=postgres://x bun install --frozen-lockfile

FROM base AS api
COPY apps/api apps/api
ENV NODE_ENV=production
WORKDIR /app/apps/api
EXPOSE 3001
CMD ["bun", "src/index.ts"]

FROM base AS web
# web type-checks against the api's exported App type
COPY apps/api apps/api
COPY apps/web apps/web
# Next bakes the /api rewrite destination at build time.
ARG API_INTERNAL_URL=http://api:3001
ENV API_INTERNAL_URL=${API_INTERNAL_URL}
RUN cd apps/web && bun run build
ENV NODE_ENV=production
WORKDIR /app/apps/web
EXPOSE 3000
CMD ["bun", "run", "start"]
