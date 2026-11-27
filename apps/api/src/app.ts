import { Elysia } from "elysia";
import { errorHandler } from "./lib/errors";
import { authPlugin } from "./plugins/auth";
import { storagePlugin } from "./plugins/storage";
import { systemRoutes } from "./features/system/routes";
import { accountsRoutes } from "./features/accounts/routes";
import { adminContentRoutes } from "./features/admin-content/routes";
import { adminCoursesRoutes } from "./features/admin-courses/routes";
import { adminEventsRoutes } from "./features/admin-events/routes";
import { adminUsersRoutes } from "./features/admin-users/routes";
import { learnRoutes } from "./features/learn/routes";
import { playRoutes } from "./features/play/routes";
// SLICE REGISTRATION: each feature adds exactly one import above and one `.use()` line below.

export const app = new Elysia()
  .use(errorHandler)
  .use(authPlugin)
  .use(storagePlugin)
  .group("/api", (api) =>
    api
      .use(systemRoutes)
      .use(accountsRoutes)
      .use(adminContentRoutes)
      .use(adminCoursesRoutes)
      .use(adminEventsRoutes)
      .use(adminUsersRoutes)
      .use(learnRoutes)
      .use(playRoutes),
  );

/** Imported (type-only) by apps/web for the Eden Treaty client. */
export type App = typeof app;
