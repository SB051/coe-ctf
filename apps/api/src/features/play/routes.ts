import { Elysia, t } from "elysia";
import { authPlugin } from "../../plugins/auth";
import { storagePlugin } from "../../plugins/storage";
import * as play from "./service";

const id = t.String({ format: "uuid" });
const eventParams = t.Object({ id });
const teamParams = t.Object({ id, teamId: id });
const ecParams = t.Object({ id, ecId: id });
const teamName = t.Object({ name: t.String({ minLength: 1, maxLength: 255, pattern: "\\S" }) });

/**
 * Player side of CTF events. Every mutation is POST/PUT; flags only travel in POST bodies.
 * Role matrix: /public/* anyone; everything else signed-in, with per-event checks in the service.
 */
export const playRoutes = new Elysia({ name: "feature:play" })
  .use(authPlugin)
  .use(storagePlugin)
  // public (no login): published events and their scoreboards only
  .get("/public/events", () => play.publicEvents())
  .get("/public/events/:id/scoreboard", ({ params }) => play.publicScoreboard(params.id), { params: eventParams })
  // signed-in players
  .get("/events", ({ user }) => play.listEvents(user), { auth: true })
  .get("/events/:id", ({ user, params }) => play.getEvent(user, params.id), { auth: true, params: eventParams })
  .post("/events/:id/join", ({ user, params, body }) => play.joinEvent(user, params.id, body.code), {
    auth: true,
    params: eventParams,
    body: t.Object({ code: t.String({ maxLength: 256 }) }),
  })
  .post("/events/:id/teams", ({ user, params, body }) => play.createTeam(user, params.id, body.name.trim()), {
    auth: true,
    params: eventParams,
    body: teamName,
  })
  .put("/events/:id/teams/:teamId", ({ user, params, body }) => play.renameTeam(user, params.id, params.teamId, body.name.trim()), {
    auth: true,
    params: teamParams,
    body: teamName,
  })
  .post("/events/:id/teams/:teamId/join", ({ user, params }) => play.joinTeam(user, params.id, params.teamId), { auth: true, params: teamParams })
  .post("/events/:id/teams/:teamId/leave", ({ user, params }) => play.leaveTeam(user, params.id, params.teamId), { auth: true, params: teamParams })
  .get("/events/:id/board", ({ user, params }) => play.board(user, params.id), { auth: true, params: eventParams })
  .get("/events/:id/scoreboard", ({ user, params }) => play.scoreboard(user, params.id), { auth: true, params: eventParams })
  .post("/events/:id/challenges/:ecId/submit", ({ user, params, body }) => play.submitFlag(user, params.id, params.ecId, body.answer), {
    auth: true,
    params: ecParams,
    body: t.Object({ answer: t.String({ maxLength: 1024 }) }),
  })
  .post("/events/:id/challenges/:ecId/hint", ({ user, params }) => play.unlockHint(user, params.id, params.ecId), { auth: true, params: ecParams })
  .get(
    "/events/:id/files/:fileId",
    async ({ user, params, storage, redirect }) => {
      const file = await play.resourceFor(user, params.id, params.fileId);
      return redirect(await storage.signedUrl(file.fileKey, { downloadName: file.fileName }), 302);
    },
    { auth: true, params: t.Object({ id, fileId: id }) },
  );
