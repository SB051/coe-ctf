import { Elysia, t } from "elysia";
import { authPlugin } from "../../plugins/auth";
import * as learn from "./service";

const course = t.Object({ id: t.String({ format: "uuid" }) });
// String + pattern, not t.Integer: coercing params fails under Bun.serve (Elysia 1.4.32 defineProperty on native params).
const page = t.Object({ id: t.String({ format: "uuid" }), page: t.String({ pattern: "^[1-9][0-9]{0,3}$" }) });

/** Learner side of courses. /public/* anyone; /courses/* any signed-in user (legacy @login_required); enrolment is checked in the service. */
export const learnRoutes = new Elysia({ name: "feature:learn" })
  .use(authPlugin)
  // public (no login): landing-page teaser, active courses only, no user data
  .get("/public/courses", () => learn.publicCourses())
  .group("/courses", (g) => g
  .get("/", ({ user, query }) => learn.listCourses(user.id, query), {
    auth: true,
    query: t.Object({
      name: t.Optional(t.String({ maxLength: 100 })),
      enrollment: t.Optional(t.Union([t.Literal("all"), t.Literal("enrolled"), t.Literal("not_enrolled")])),
      type: t.Optional(t.String({ format: "uuid" })),
    }),
  })
  .get("/types", () => learn.listCourseTypes(), { auth: true })
  .get("/me", ({ user }) => learn.myStats(user.id), { auth: true })
  .get("/:id", ({ user, params }) => learn.courseDetail(user.id, params.id), { auth: true, params: course })
  .post("/:id/enroll", ({ user, params }) => learn.enroll(user.id, params.id), { auth: true, params: course })
  .get("/:id/pages/:page", ({ user, params }) => learn.viewPage(user.id, params.id, Number(params.page)), { auth: true, params: page })
  .get("/:id/pages/:page/hint", ({ user, params }) => learn.questionHint(user.id, params.id, Number(params.page)), { auth: true, params: page })
  .post("/:id/pages/:page/position", ({ user, params }) => learn.savePosition(user.id, params.id, Number(params.page)), { auth: true, params: page })
  .post("/:id/pages/:page/complete", ({ user, params }) => learn.completeSection(user.id, params.id, Number(params.page)), { auth: true, params: page })
  .post("/:id/pages/:page/answer", ({ user, params, body }) => learn.submitAnswer(user.id, params.id, Number(params.page), body.answer), {
    auth: true,
    params: page,
    body: t.Object({ answer: t.String({ minLength: 1, maxLength: 512 }) }),
  }));
