import { active, isUniqueViolation, prisma, softDelete, type Prisma, type ScoreTransactionStatus } from "@coe-ctf/db";
import type { CurrentUser } from "../../plugins/auth";
import { ApiError, conflict, contributorCannotCompete, forbidden, notFound } from "../../lib/errors";

// ---------- access ----------

export const isAdmin = (u: CurrentUser) => u.roles.includes("admin");

/**
 * Admin: everything. Contributor of this event (active EventRole): read-only.
 * Decision pending PO (spec Q4): contributor = read-only staff view; global `staff` gets nothing extra.
 */
export async function requireEventAccess(user: CurrentUser, eventId: string, write = false) {
  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw notFound("การแข่งขัน");
  if (isAdmin(user)) return event;
  if (!write) {
    const role = await prisma.eventRole.findFirst({ where: { eventId, userId: user.id, role: "contributor", ...active } });
    if (role) return event;
  }
  throw forbidden();
}

/** GET /admin/events/:id: the event plus the counts shown on its admin tabs (active rows only). */
export async function getEventDetail(user: CurrentUser, eventId: string) {
  const event = await requireEventAccess(user, eventId);
  const where = { eventId, ...active };
  const [eventChallenges, teams, roles] = await Promise.all([
    prisma.eventChallenge.count({ where }),
    prisma.team.count({ where }),
    prisma.eventRole.groupBy({ by: ["role"], where, _count: { _all: true } }),
  ]);
  const competitors = roles.find((r) => r.role === "competitor")?._count._all ?? 0;
  return { ...event, _count: { eventChallenges, teams, roles: roles.reduce((n, r) => n + r._count._all, 0), competitors } };
}

// ---------- validation ----------

export type FieldErrors = Record<string, string>;
const invalid = (fields: FieldErrors, message = "ข้อมูลไม่ถูกต้อง ตรวจสอบช่องที่ไฮไลต์") => new ApiError(422, "VALIDATION", message, { fields });

export type EventDates = {
  publishStartedAt: Date;
  publishEndedAt: Date;
  registerStartedAt: Date;
  registerEndedAt: Date;
  startedAt: Date;
  endedAt: Date;
};

/** Spec B-20. Register may overlap the competition (PO decides); the event must stay published while it runs. */
export function eventDateErrors(d: EventDates): FieldErrors {
  const e: FieldErrors = {};
  const t = (x: Date) => x.getTime();
  if (t(d.registerEndedAt) < t(d.registerStartedAt)) e.registerEndedAt = "เวลาปิดรับสมัครต้องไม่ก่อนเวลาเปิดรับสมัคร";
  if (t(d.endedAt) <= t(d.startedAt)) e.endedAt = "เวลาจบการแข่งขันต้องหลังเวลาเริ่มแข่งขัน";
  if (t(d.publishEndedAt) <= t(d.publishStartedAt)) e.publishEndedAt = "เวลาสิ้นสุดการเผยแพร่ต้องหลังเวลาเริ่มเผยแพร่";
  else if (t(d.publishEndedAt) < t(d.endedAt)) e.publishEndedAt = "ต้องเผยแพร่ไว้อย่างน้อยจนจบการแข่งขัน";
  if (t(d.publishStartedAt) > t(d.startedAt)) e.publishStartedAt = "ต้องเริ่มเผยแพร่ก่อนหรือพร้อมเวลาเริ่มแข่งขัน";
  return e;
}

const scoreMessages = {
  firstBloodScore: "โบนัส first blood ต้องเป็น 0 หรือมากกว่า",
  successScore: "คะแนนเมื่อทำได้ต้องเป็น 0 หรือมากกว่า",
  hintScore: "คะแนนคำใบ้ต้องเป็น 0 หรือติดลบ เช่น -20",
  failScore: "คะแนนเมื่อตอบผิดต้องเป็น 0 หรือติดลบ เช่น -5",
} as const;
const checkToField = {
  first_blood: "firstBloodScore",
  success: "successScore",
  hint: "hintScore",
  fail: "failScore",
} as const;

/** The DB CHECKs are the source of truth for score signs; turn their violation into a field error. */
export function scoreCheckError(err: unknown): ApiError | null {
  const m = JSON.stringify((err as { meta?: unknown })?.meta ?? {}).match(/event_challenges_(first_blood|success|hint|fail)_score_check/);
  if (!m) return null;
  const field = checkToField[m[1] as keyof typeof checkToField];
  return invalid({ [field]: scoreMessages[field] }, scoreMessages[field]);
}

// ---------- events ----------

export type EventInput = EventDates & {
  code: string;
  name: string;
  description: string;
  type: "solo" | "team";
  flagPrefix: string;
  status?: "active" | "deleted";
};

function checkEvent(body: EventInput) {
  const fields = eventDateErrors(body);
  if (Object.keys(fields).length) throw invalid(fields, Object.values(fields)[0]);
}
const codeTaken = (e: unknown) => {
  if (isUniqueViolation(e)) return invalid({ code: "รหัสเข้าร่วมนี้มีการแข่งขันอื่นใช้แล้ว เลือกรหัสอื่น" }, "รหัสเข้าร่วมนี้ถูกใช้แล้ว");
  return e;
};

export async function listEvents(user: CurrentUser, q: { name?: string; type?: "solo" | "team"; status?: "active" | "deleted"; page: number; pageSize: number }) {
  const where: Prisma.EventWhereInput = {
    ...(q.name ? { name: { contains: q.name, mode: "insensitive" } } : {}),
    ...(q.type ? { type: q.type } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(isAdmin(user) ? {} : { roles: { some: { userId: user.id, role: "contributor", ...active } } }),
  };
  const [items, total] = await Promise.all([
    prisma.event.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: { _count: { select: { eventChallenges: { where: active }, roles: { where: active }, teams: { where: active } } } },
    }),
    prisma.event.count({ where }),
  ]);
  return { items, total, page: q.page, pageSize: q.pageSize };
}

export async function createEvent(user: CurrentUser, body: EventInput) {
  checkEvent(body);
  return prisma.event.create({ data: { ...body, createdById: user.id, updatedById: user.id } }).catch((e) => {
    throw codeTaken(e);
  });
}

export async function updateEvent(user: CurrentUser, id: string, body: EventInput) {
  checkEvent(body);
  await requireEventAccess(user, id, true);
  return prisma.event.update({ where: { id }, data: { ...body, updatedById: user.id } }).catch((e) => {
    throw codeTaken(e);
  });
}

// ---------- event challenges ----------

export type Scores = { firstBloodScore: number; successScore: number; hintScore: number; failScore: number };

export async function listEventChallenges(eventId: string) {
  const [rows, counts, solves] = await Promise.all([
    prisma.eventChallenge.findMany({
      where: { eventId, ...active },
      include: { challenge: { select: { id: true, name: true, hardLevel: true, status: true, category: { select: { id: true, name: true } } } } },
      orderBy: { createdAt: "asc" },
    }),
    prisma.scoreTransaction.groupBy({ by: ["eventChallengeId"], where: { eventId }, _count: { _all: true } }),
    prisma.scoreTransaction.groupBy({ by: ["eventChallengeId"], where: { eventId, status: { in: ["first_blood", "success"] } }, _count: { _all: true } }),
  ]);
  const txCount = new Map(counts.map((c) => [c.eventChallengeId, c._count._all]));
  const solveCount = new Map(solves.map((c) => [c.eventChallengeId, c._count._all]));
  return rows.map((r) => ({ ...r, transactionCount: txCount.get(r.id) ?? 0, solveCount: solveCount.get(r.id) ?? 0 }));
}

/** Active library challenges not attached (actively) to this event. Spec T-46. */
export async function availableChallenges(eventId: string) {
  return prisma.challenge.findMany({
    where: { ...active, eventChallenges: { none: { eventId, ...active } } },
    select: { id: true, name: true, hardLevel: true, category: { select: { id: true, name: true } } },
    orderBy: { name: "asc" },
  });
}

/**
 * Attach one or many challenges (legacy single add + "add multiple"). All or nothing.
 * (event, challenge) is UNIQUE in the DB: a previously removed row is reactivated with the new scores.
 */
export async function attachChallenges(user: CurrentUser, eventId: string, items: Array<Scores & { challengeId: string }>) {
  await requireEventAccess(user, eventId, true);
  const challenges = await prisma.challenge.findMany({ where: { id: { in: items.map((i) => i.challengeId) }, ...active }, select: { id: true, name: true } });
  const names = new Map(challenges.map((c) => [c.id, c.name]));
  for (const i of items) if (!names.has(i.challengeId)) throw notFound("โจทย์ในคลัง");
  let index = 0;
  try {
    return await prisma.$transaction(async (tx) => {
      const out = [];
      for (const [i, item] of items.entries()) {
        index = i;
        const { challengeId, ...scores } = item;
        const existing = await tx.eventChallenge.findUnique({ where: { eventId_challengeId: { eventId, challengeId } } });
        if (existing?.status === "active")
          throw conflict("ALREADY_ATTACHED", `โจทย์ "${names.get(challengeId)}" อยู่ในการแข่งขันนี้แล้ว แก้คะแนนจากรายการแทน`);
        out.push(
          existing
            ? await tx.eventChallenge.update({ where: { id: existing.id }, data: { ...scores, status: "active", updatedById: user.id } })
            : await tx.eventChallenge.create({ data: { eventId, challengeId, ...scores, createdById: user.id, updatedById: user.id } }),
        );
      }
      return out;
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict("ALREADY_ATTACHED", "โจทย์นี้อยู่ในการแข่งขันนี้แล้ว แก้คะแนนจากรายการแทน");
    const check = scoreCheckError(e);
    if (check) {
      check.details = { ...(check.details as object), index };
      throw check;
    }
    throw e;
  }
}

async function findEventChallenge(eventId: string, ecId: string) {
  const ec = await prisma.eventChallenge.findFirst({ where: { id: ecId, eventId, ...active } });
  if (!ec) throw notFound("โจทย์ในการแข่งขัน");
  return ec;
}

/** Scores are snapshotted into the ledger (R-29): this never touches score_transactions. */
export async function updateEventChallenge(user: CurrentUser, eventId: string, ecId: string, scores: Scores) {
  await requireEventAccess(user, eventId, true);
  await findEventChallenge(eventId, ecId);
  return prisma.eventChallenge.update({ where: { id: ecId }, data: { ...scores, updatedById: user.id } }).catch((e) => {
    throw scoreCheckError(e) ?? e;
  });
}

export async function removeEventChallenge(user: CurrentUser, eventId: string, ecId: string) {
  await requireEventAccess(user, eventId, true);
  await findEventChallenge(eventId, ecId);
  await softDelete(prisma.eventChallenge, ecId, user.id);
  return { ok: true };
}

// ---------- event roles ----------

const userSelect = { id: true, name: true, username: true, email: true, firstName: true, lastName: true } as const;

export function listRoles(eventId: string) {
  return prisma.eventRole.findMany({ where: { eventId, ...active }, include: { user: { select: userSelect } }, orderBy: [{ role: "desc" }, { createdAt: "asc" }] });
}

/** R-45: admin adds anyone, no code, any time. UNIQUE(event,user): a revoked row is reactivated. */
export async function assignRole(user: CurrentUser, eventId: string, userId: string, role: "competitor" | "contributor") {
  await requireEventAccess(user, eventId, true);
  if (!(await prisma.user.findUnique({ where: { id: userId } }))) throw notFound("ผู้ใช้");
  const existing = await prisma.eventRole.findUnique({ where: { eventId_userId: { eventId, userId } } });
  if (existing?.status === "active") throw conflict("ALREADY_HAS_ROLE", "ผู้ใช้นี้มีบทบาทในการแข่งขันนี้แล้ว เปลี่ยนบทบาทจากรายการแทน");
  if (role === "contributor") await assertNotInTeam(eventId, userId);
  if (existing) return prisma.eventRole.update({ where: { id: existing.id }, data: { role, status: "active", updatedById: user.id } });
  return prisma.eventRole.create({ data: { eventId, userId, role, createdById: user.id, updatedById: user.id } }).catch((e) => {
    throw isUniqueViolation(e) ? conflict("ALREADY_HAS_ROLE", "ผู้ใช้นี้มีบทบาทในการแข่งขันนี้แล้ว") : e;
  });
}

async function findRole(eventId: string, roleId: string) {
  const r = await prisma.eventRole.findFirst({ where: { id: roleId, eventId, ...active } });
  if (!r) throw notFound("บทบาท");
  return r;
}

/** Owner decision: contributors cannot compete, so a team member must leave the team first. */
async function assertNotInTeam(eventId: string, userId: string) {
  if (await prisma.teamMember.findUnique({ where: { eventId_userId: { eventId, userId } } }))
    throw conflict("IN_TEAM", "ผู้ใช้นี้อยู่ในทีมของการแข่งขันนี้ นำออกจากทีมก่อนจึงจะตั้งเป็นผู้ร่วมจัดได้");
}

export async function changeRole(user: CurrentUser, eventId: string, roleId: string, role: "competitor" | "contributor") {
  await requireEventAccess(user, eventId, true);
  const current = await findRole(eventId, roleId);
  if (role === "contributor") await assertNotInTeam(eventId, current.userId);
  return prisma.eventRole.update({ where: { id: roleId }, data: { role, updatedById: user.id } });
}

export async function revokeRole(user: CurrentUser, eventId: string, roleId: string) {
  await requireEventAccess(user, eventId, true);
  await findRole(eventId, roleId);
  await softDelete(prisma.eventRole, roleId, user.id);
  return { ok: true };
}

export function searchUsers(q: string) {
  return prisma.user.findMany({
    where: {
      status: "active",
      OR: ["name", "username", "email", "firstName", "lastName"].map((f) => ({ [f]: { contains: q, mode: "insensitive" } })),
    },
    select: userSelect,
    take: 20,
    orderBy: { username: "asc" },
  });
}

// ---------- competitors + ledger ----------

/** Everyone with an event role, their team in this event and their ledger total (SUM of all their rows). */
export async function listCompetitors(eventId: string) {
  const [roles, members, sums] = await Promise.all([
    listRoles(eventId),
    prisma.teamMember.findMany({ where: { eventId }, include: { team: { select: { id: true, name: true, status: true } } } }),
    prisma.scoreTransaction.groupBy({ by: ["userId"], where: { eventId }, _sum: { score: true } }),
  ]);
  const team = new Map(members.map((m) => [m.userId, m.team]));
  const score = new Map(sums.map((s) => [s.userId, s._sum.score ?? 0]));
  return roles.map((r) => ({ ...r, team: team.get(r.userId) ?? null, score: score.get(r.userId) ?? 0 }));
}

export async function listTransactions(
  user: CurrentUser,
  eventId: string,
  q: { eventChallengeId?: string; status?: ScoreTransactionStatus; teamId?: string; userId?: string; page: number; pageSize: number },
) {
  const where: Prisma.ScoreTransactionWhereInput = {
    eventId,
    ...(q.eventChallengeId ? { eventChallengeId: q.eventChallengeId } : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(q.teamId ? { teamId: q.teamId } : {}),
    ...(q.userId ? { userId: q.userId } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.scoreTransaction.findMany({
      where,
      orderBy: { createdAt: "desc" },
      skip: (q.page - 1) * q.pageSize,
      take: q.pageSize,
      include: {
        user: { select: userSelect },
        team: { select: { id: true, name: true } },
        eventChallenge: { select: { id: true, challenge: { select: { name: true } } } },
      },
    }),
    prisma.scoreTransaction.count({ where }),
  ]);
  // Submitted answers include correct flags: admins only.
  const safe = isAdmin(user) ? items : items.map((i) => ({ ...i, answer: "" }));
  return { items: safe, total, page: q.page, pageSize: q.pageSize };
}

/**
 * The only ledger DELETE (R-47): hard delete, so the user/team can solve again; no first-blood promotion.
 * Audited in score_transaction_corrections (who, when, reason, the full row) in the same transaction.
 */
export async function deleteTransaction(user: CurrentUser, eventId: string, txId: string, reason: string) {
  await requireEventAccess(user, eventId, true);
  const tx = await prisma.scoreTransaction.findFirst({ where: { id: txId, eventId } });
  if (!tx) throw notFound("รายการคะแนน");
  await prisma.$transaction([
    prisma.scoreTransaction.delete({ where: { id: txId } }),
    prisma.scoreTransactionCorrection.create({
      data: { transactionId: tx.id, eventId, reason, snapshot: JSON.parse(JSON.stringify(tx)), deletedById: user.id },
    }),
  ]);
  return { ok: true };
}

export function listCorrections(eventId: string) {
  return prisma.scoreTransactionCorrection.findMany({
    where: { eventId },
    orderBy: { deletedAt: "desc" },
    take: 100,
    select: { id: true, transactionId: true, reason: true, snapshot: true, deletedAt: true, deletedBy: { select: { name: true, username: true } } },
  });
}

// ---------- teams ----------

const teamInclude = {
  event: { select: { id: true, name: true, type: true } },
  members: { include: { user: { select: userSelect } }, orderBy: { joinedAt: "asc" } },
} as const;

export async function listTeams(q: { eventId?: string; name?: string; status?: "active" | "deleted"; page: number; pageSize: number }) {
  const where: Prisma.TeamWhereInput = {
    ...(q.eventId ? { eventId: q.eventId } : {}),
    ...(q.name ? { name: { contains: q.name, mode: "insensitive" } } : {}),
    ...(q.status ? { status: q.status } : {}),
  };
  const [items, total] = await Promise.all([
    prisma.team.findMany({ where, include: teamInclude, orderBy: { createdAt: "desc" }, skip: (q.page - 1) * q.pageSize, take: q.pageSize }),
    prisma.team.count({ where }),
  ]);
  return { items, total, page: q.page, pageSize: q.pageSize };
}

export async function getTeam(id: string) {
  const team = await prisma.team.findUnique({ where: { id }, include: teamInclude });
  if (!team) throw notFound("ทีม");
  return team;
}

/** B-36 fix: a team always belongs to a team-type event. */
export async function createTeam(user: CurrentUser, eventId: string, name: string) {
  const event = await requireEventAccess(user, eventId, true);
  if (event.type !== "team") throw invalid({ eventId: "การแข่งขันนี้เป็นแบบเดี่ยว สร้างทีมได้เฉพาะการแข่งขันแบบทีม" }, "การแข่งขันนี้เป็นแบบเดี่ยว");
  return prisma.team.create({ data: { eventId, name, createdById: user.id, updatedById: user.id } });
}

export async function updateTeam(user: CurrentUser, id: string, data: { name: string; organizationName?: string }) {
  await getTeam(id);
  return prisma.team.update({ where: { id }, data: { ...data, updatedById: user.id } });
}

export async function setTeamStatus(user: CurrentUser, id: string, status: "active" | "deleted") {
  await getTeam(id);
  return prisma.team.update({ where: { id }, data: { status, updatedById: user.id } });
}

/** Admin bypasses windows; the user also gets a competitor role so they can open the board. */
export async function addMember(user: CurrentUser, teamId: string, userId: string) {
  const team = await getTeam(teamId);
  if (!(await prisma.user.findUnique({ where: { id: userId } }))) throw notFound("ผู้ใช้");
  const role = await prisma.eventRole.findUnique({ where: { eventId_userId: { eventId: team.eventId, userId } } });
  if (role?.status === "active" && role.role === "contributor") throw contributorCannotCompete();
  try {
    await prisma.$transaction([
      prisma.teamMember.create({ data: { teamId, eventId: team.eventId, userId } }),
      prisma.eventRole.upsert({
        where: { eventId_userId: { eventId: team.eventId, userId } },
        update: { role: "competitor", status: "active", updatedById: user.id },
        create: { eventId: team.eventId, userId, createdById: user.id, updatedById: user.id },
      }),
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict("ALREADY_IN_TEAM", "ผู้ใช้นี้อยู่ในทีมอื่นของการแข่งขันนี้แล้ว นำออกจากทีมเดิมก่อน");
    throw e;
  }
  return getTeam(teamId);
}

/** R-48: the team creator ("header") cannot be removed. Past ledger rows keep their team. */
export async function removeMember(teamId: string, userId: string) {
  const team = await getTeam(teamId);
  if (team.createdById === userId) throw conflict("TEAM_HEADER", "นำหัวหน้าทีม (ผู้สร้างทีม) ออกจากทีมไม่ได้");
  const { count } = await prisma.teamMember.deleteMany({ where: { teamId, userId } });
  if (!count) throw notFound("สมาชิกในทีม");
  return getTeam(teamId);
}

// ---------- dashboard ----------

const HOUR = 3600_000;
const BKK = 7 * HOUR; // Asia/Bangkok has no DST
const solved = ["first_blood", "success"] as ScoreTransactionStatus[];

/** Start of the current Bangkok calendar day, as a UTC instant. */
export const bangkokDayStart = (now: Date) => new Date(Math.floor((now.getTime() + BKK) / (24 * HOUR)) * 24 * HOUR - BKK);

/**
 * Admin home numbers. "Week" = the last 7 days (rolling), "today" = since Bangkok midnight.
 * Submissions = answer rows of score_transactions (hint unlocks excluded); correct = first_blood + success.
 */
export async function dashboard(now = new Date()) {
  const weekAgo = new Date(now.getTime() - 7 * 24 * HOUR);
  const today = bangkokDayStart(now);
  const firstHour = new Date(Math.floor(now.getTime() / HOUR) * HOUR - 23 * HOUR);
  const [newUsersThisWeek, submissionsToday, correctToday, hours, [learners], solves, users] = await Promise.all([
    prisma.user.count({ where: { createdAt: { gte: weekAgo } } }),
    prisma.scoreTransaction.count({ where: { type: "answer", createdAt: { gte: today } } }),
    prisma.scoreTransaction.count({ where: { type: "answer", status: { in: solved }, createdAt: { gte: today } } }),
    prisma.$queryRaw<{ hour: Date; total: number; correct: number }[]>`
      SELECT date_trunc('hour', created_at) AS hour, COUNT(*)::int AS total,
             COUNT(*) FILTER (WHERE status IN ('first_blood', 'success'))::int AS correct
      FROM score_transactions
      WHERE type = 'answer' AND created_at >= ${firstHour}
      GROUP BY 1`,
    prisma.$queryRaw<{ users: number; courses: number }[]>`
      SELECT COUNT(DISTINCT user_id)::int AS users, COUNT(DISTINCT course_id)::int AS courses
      FROM course_transactions WHERE status = 'active' AND created_at >= ${weekAgo}`,
    prisma.scoreTransaction.findMany({
      where: { status: { in: solved } },
      orderBy: { createdAt: "desc" },
      take: 10,
      select: { status: true, createdAt: true, user: { select: { name: true, username: true } }, team: { select: { name: true } }, eventChallenge: { select: { challenge: { select: { name: true } } } } },
    }),
    prisma.user.findMany({ orderBy: { createdAt: "desc" }, take: 10, select: { name: true, username: true, createdAt: true } }),
  ]);
  const byHour = new Map(hours.map((h) => [h.hour.getTime(), h]));
  const submissionsPerHour = Array.from({ length: 24 }, (_, i) => {
    const t = firstHour.getTime() + i * HOUR;
    return { hour: new Date(t).toISOString(), total: byHour.get(t)?.total ?? 0, correct: byHour.get(t)?.correct ?? 0 };
  });
  type Activity = { kind: "first_blood" | "solve" | "register"; actorName: string; subject: string | null; at: Date };
  const recentActivity: Activity[] = [
    ...solves.map((s) => ({
      kind: s.status === "first_blood" ? ("first_blood" as const) : ("solve" as const),
      actorName: s.team?.name ?? (s.user.name || s.user.username || "ผู้เล่น"),
      subject: s.eventChallenge.challenge.name,
      at: s.createdAt,
    })),
    ...users.map((u) => ({ kind: "register" as const, actorName: u.name || u.username || "ผู้เล่น", subject: null, at: u.createdAt })),
  ]
    .sort((a, b) => b.at.getTime() - a.at.getTime())
    .slice(0, 10);
  return {
    newUsersThisWeek,
    submissionsToday,
    correctToday,
    submissionsPerHour,
    activeLearnersThisWeek: learners?.users ?? 0,
    activeCoursesThisWeek: learners?.courses ?? 0,
    recentActivity,
  };
}
