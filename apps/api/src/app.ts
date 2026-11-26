import { Elysia } from "elysia";
import { errorHandler } from "./lib/errors";
import { authPlugin } from "./plugins/auth";
import { storagePlugin } from "./plugins/storage";
import { adminContentRoutes } from "./features/admin-content/routes";
import { systemRoutes } from "./features/system/routes";
// SLICE REGISTRATION: each feature adds exactly one import above and one `.use()` line below.

export const app = new Elysia()
  .use(errorHandler)
  .use(authPlugin)
  .use(storagePlugin)
  .group("/api", (api) =>
    api
      .use(adminContentRoutes)
      .use(systemRoutes),
  );

/** Imported (type-only) by apps/web for the Eden Treaty client. */
export type App = typeof app;
