import { active, isUniqueViolation, prisma, type Event } from "@coe-ctf/db";
import { env } from "../../env";
import { isCorrectAnswer } from "../../lib/answers";
import { ApiError, conflict, contributorCannotCompete, forbidden, notFound } from "../../lib/errors";
import { publish } from "../../lib/pubsub";
import type { CurrentUser } from "../../plugins/auth";

// Defaults chosen for open PO questions (see docs/specs/play-and-events.md Q5, Q7, Q8, Q12).
export const TEAM_SIZE_LIMIT = 4;
export const SUBMIT_LIMIT = { max: 10, windowMs: 60_000 };

type User = Pick<CurrentUser, "id" | "roles">;
const isAdmin = (u: User) => u.roles.includes("admin");
const between = (now: Date, from: Date, to: Date) => from <= now && now <= to; // legacy bounds are inclusive

const err = {
  registrationClosed: () => new ApiError(403, "REGISTRATION_CLOSED", "ช่วงลงทะเบียนของการแข่งขันนี้ปิดอยู่"),
  notJoined: () => new ApiError(403, "NOT_JOINED", "คุณยังไม่ได้เข้าร่วมการแข่งขันนี้ ใส่รหัสเข้าร่วมที่หน้าการแข่งขันก่อน"),
  noTeam: () => new ApiError(403, "NO_TEAM", "ต้องสร้างหรือเข้าร่วมทีมก่อนจึงจะเล่นโจทย์ได้"),
  notStarted: () => new ApiError(403, "EVENT_NOT_STARTED", "การแข่งขันยังไม่เริ่ม รอจนถึงเวลาเริ่มแข่ง"),
  ended: () => new ApiError(403, "EVENT_ENDED", "หมดเวลาการแข่งขันแล้ว"),
  teamLocked: () => new ApiError(403, "TEAM_LOCKED", "การแข่งขันเริ่มแล้ว เปลี่ยนสมาชิกทีมไม่ได้"),
  soloEvent: () => conflict("SOLO_EVENT", "การแข่งขันนี้เป็นแบบเดี่ยว ไม่มีทีม"),
};

// ---------------------------------------------------------------------------------------------
// Event visibility and windows
// ---------------------------------------------------------------------------------------------

export function phaseOf(e: Event, now = new Date()) {
  return {
    published: between(now, e.publishStartedAt, e.publishEndedAt),
    registrationOpen: between(now, e.registerStartedAt, e.registerEndedAt),
    started: e.startedAt <= now,
    running: between(now, e.startedAt, e.endedAt),
    ended: now > e.endedAt,
  };
}

const eventPublic = (e: Event) => ({
  id: e.id,
  name: e.name,
  description: e.description,
  type: e.type,
  flagPrefix: e.flagPrefix,
  startedAt: e.startedAt,
  endedAt: e.endedAt,
  registerStartedAt: e.registerStartedAt,
  registerEndedAt: e.registerEndedAt,
  publishStartedAt: e.publishStartedAt,
  publishEndedAt: e.publishEndedAt,
});

async function membership(userId: string, eventId: string) {
  const [role, member] = await Promise.all([
    prisma.eventRole.findUnique({ where: { eventId_userId: { eventId, userId } } }),
    prisma.teamMember.findUnique({ where: { eventId_userId: { eventId, userId } }, include: { team: true } }),
  ]);
  const activeRole = role?.status === "active" ? role.role : null;
  return {
    joined: activeRole === "competitor", // contributors are staff of the event, never players
    contributor: activeRole === "contributor",
    teamId: member && member.team.status === "active" ? member.teamId : null,
  };
}

/** Active event or 404. Hidden (deleted) events are 404 for everyone in the player API. */
async function loadEvent(eventId: string) {
  const event = await prisma.event.findFirst({ where: { id: eventId, ...active } });
  if (!event) throw notFound("การแข่งขัน");
  return event;
}

/**
 * Player gate shared by board, submit and hint (legacy R-17 order, fixed B-13):
 * team event without team -> NO_TEAM, not started -> EVENT_NOT_STARTED, not joined -> NOT_JOINED.
 * Admins pass everything and play in "preview" mode (no ledger rows).
 */
async function playerGate(user: User, eventId: string) {
  const event = await loadEvent(eventId);
  const m = await membership(user.id, eventId);
  if (!isAdmin(user)) {
    if (!m.joined) throw err.notJoined();
    if (event.type === "team" && !m.teamId) throw err.noTeam();
    if (event.startedAt > new Date()) throw err.notStarted();
  }
  return { event, ...m, admin: isAdmin(user) };
}

// ---------------------------------------------------------------------------------------------
// Event list / detail / join
// ---------------------------------------------------------------------------------------------

export async function listEvents(user: User) {
  const now = new Date();
  const roles = await prisma.eventRole.findMany({ where: { userId: user.id, ...active }, select: { eventId: true } });
  const joinedIds = new Set(roles.map((r) => r.eventId));
  const events = await prisma.event.findMany({
    where: isAdmin(user)
      ? active // R-01 admin sees every (non-deleted) event
      : { ...active, publishStartedAt: { lte: now }, publishEndedAt: { gte: now } },
    orderBy: { startedAt: "desc" },
  });
  return events
    .map((e) => ({ ...eventPublic(e), joined: joinedIds.has(e.id), phase: phaseOf(e, now) }))
    .filter((e) => isAdmin(user) || e.joined || now <= e.registerEndedAt); // R-02 unjoined events vanish after registration
}

export async function getEvent(user: User, eventId: string) {
  const event = await loadEvent(eventId);
  const m = await membership(user.id, eventId);
  const phase = phaseOf(event);
  if (!isAdmin(user) && !m.joined && !phase.published) throw notFound("การแข่งขัน");
  const teams =
    event.type === "team"
      ? await prisma.team.findMany({
          where: { eventId, ...active },
          orderBy: { createdAt: "asc" },
          select: {
            id: true,
            name: true,
            members: { orderBy: { joinedAt: "asc" }, select: { user: { select: { id: true, name: true, username: true } } } },
          },
        })
      : [];
  return {
    ...eventPublic(event),
    phase,
    joined: m.joined,
    myTeamId: m.teamId,
    isAdmin: isAdmin(user),
    teamSizeLimit: TEAM_SIZE_LIMIT,
    teams: teams.map((t) => ({ id: t.id, name: t.name, members: t.members.map((x) => ({ id: x.user.id, name: displayName(x.user) })) })),
  };
}

const joinRateLimit = (user: User) => {
  // Code guessing: one attempt budget per user shared by both join routes (same window as flag submits).
  if (rateLimited(`join:${user.id}`)) throw new ApiError(429, "RATE_LIMITED", "ลองรหัสถี่เกินไป รอสักครู่แล้วลองใหม่");
};

export async function joinEvent(user: User, eventId: string, code: string) {
  joinRateLimit(user);
  return joinChecked(user, eventId, code);
}

async function joinChecked(user: User, eventId: string, code: string) {
  const event = await loadEvent(eventId);
  const phase = phaseOf(event);
  if (!isAdmin(user)) {
    if (!phase.published) throw notFound("การแข่งขัน"); // B-02
    if (!phase.registrationOpen) throw err.registrationClosed(); // R-05
  }
  if (event.code !== code) throw new ApiError(400, "CODE_MISMATCH", "รหัสเข้าร่วมไม่ตรงกับงานนี้ ตรวจสอบกับผู้จัดงาน"); // R-06 exact
  if ((await membership(user.id, eventId)).contributor) throw contributorCannotCompete();
  try {
    await prisma.eventRole.create({ data: { eventId, userId: user.id, createdById: user.id, updatedById: user.id } });
  } catch (e) {
    if (!isUniqueViolation(e)) throw e; // B-01: joining twice is a no-op
  }
  return { joined: true };
}

const codeNotFound = () => new ApiError(400, "CODE_MISMATCH", "ไม่พบการแข่งขันที่เปิดรับสมัครด้วยรหัสนี้ ตรวจสอบกับผู้จัดงาน");

/**
 * Join with only the code. Every non-joinable case (no such code, deleted, unpublished, registration closed)
 * gives the same error so the code's existence is never revealed. Then the exact same join as POST /events/:id/join.
 */
export async function joinEventByCode(user: User, code: string) {
  joinRateLimit(user);
  const event = await prisma.event.findUnique({ where: { code } }); // exact, case-sensitive like joinEvent (R-06)
  if (!event || event.status !== "active") throw codeNotFound();
  const phase = phaseOf(event);
  if (!isAdmin(user) && (!phase.published || !phase.registrationOpen)) throw codeNotFound();
  await joinChecked(user, event.id, code);
  return { eventId: event.id, joined: true };
}

// ---------------------------------------------------------------------------------------------
// Teams
// ---------------------------------------------------------------------------------------------

/** Team changes: joined event, team type, registration open and (default) before the competition starts. */
async function teamGate(user: User, eventId: string) {
  const event = await loadEvent(eventId);
  if (event.type !== "team") throw err.soloEvent();
  const m = await membership(user.id, eventId);
  if (m.contributor) throw contributorCannotCompete();
  if (!isAdmin(user)) {
    if (!m.joined) throw err.notJoined(); // B-05
    const phase = phaseOf(event);
    if (phase.started) throw err.teamLocked(); // B-09: membership locks at start
    if (!phase.registrationOpen) throw err.registrationClosed();
  }
  return { event, ...m };
}

async function loadTeam(eventId: string, teamId: string) {
  const team = await prisma.team.findFirst({ where: { id: teamId, eventId, ...active } }); // B-07/B-08
  if (!team) throw notFound("ทีม");
  return team;
}

export async function createTeam(user: User, eventId: string, name: string) {
  await teamGate(user, eventId);
  try {
    return await prisma.team.create({
      data: { eventId, name, createdById: user.id, updatedById: user.id, members: { create: { userId: user.id } } },
      select: { id: true, name: true },
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict("ALREADY_IN_TEAM", "คุณอยู่ในทีมของการแข่งขันนี้แล้ว ออกจากทีมเดิมก่อน"); // B-06
    throw e;
  }
}

export async function renameTeam(user: User, eventId: string, teamId: string, name: string) {
  const { teamId: mine } = await teamGate(user, eventId);
  await loadTeam(eventId, teamId);
  if (mine !== teamId && !isAdmin(user)) throw forbidden("คุณไม่ได้เป็นสมาชิกของทีมนี้"); // R-10
  return prisma.team.update({ where: { id: teamId }, data: { name, updatedById: user.id }, select: { id: true, name: true } });
}

export async function joinTeam(user: User, eventId: string, teamId: string) {
  await teamGate(user, eventId);
  await loadTeam(eventId, teamId);
  try {
    await prisma.$transaction(async (tx) => {
      // Row lock serialises concurrent joins so the size limit cannot be overshot.
      await tx.$queryRaw`SELECT id FROM teams WHERE id = ${teamId}::uuid FOR UPDATE`;
      const count = await tx.teamMember.count({ where: { teamId } });
      if (count >= TEAM_SIZE_LIMIT) throw conflict("TEAM_FULL", `ทีมนี้มีสมาชิกครบ ${TEAM_SIZE_LIMIT} คนแล้ว เลือกทีมอื่นหรือสร้างทีมใหม่`);
      await tx.teamMember.create({ data: { teamId, eventId, userId: user.id } });
    });
  } catch (e) {
    if (isUniqueViolation(e)) throw conflict("ALREADY_IN_TEAM", "คุณอยู่ในทีมของการแข่งขันนี้แล้ว ออกจากทีมเดิมก่อน"); // R-14
    throw e;
  }
  return { teamId };
}

export async function leaveTeam(user: User, eventId: string, teamId: string) {
  await teamGate(user, eventId);
  await loadTeam(eventId, teamId);
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM teams WHERE id = ${teamId}::uuid FOR UPDATE`;
    const removed = await tx.teamMember.deleteMany({ where: { teamId, userId: user.id } });
    if (removed.count === 0) throw forbidden("คุณไม่ได้เป็นสมาชิกของทีมนี้");
    // R-15: last member out soft-deletes the team.
    if ((await tx.teamMember.count({ where: { teamId } })) === 0)
      await tx.team.update({ where: { id: teamId }, data: { status: "deleted", updatedById: user.id } });
  });
  return { left: true };
}

// ---------------------------------------------------------------------------------------------
// Scoring: the ONE ranking function (board header, scoreboard, dashboard, public scoreboard)
// ---------------------------------------------------------------------------------------------

export type Standing = {
  id: string;
  name: string;
  teamId: string | null;
  teamName: string | null;
  score: number;
  reachedAt: Date | null;
  solvedCount: number;
  lastSolvedAt: Date | null;
  rank: number;
};

/**
 * Score = SUM of ledger rows for active event challenges, excluding admins (B-19).
 * Tie-break: earliest time the current score was reached (last row with a non-zero score), never-scored last.
 * Rank = row position (1,2,3...), as on the legacy dashboard.
 * Teams: active teams of the event. Individuals: joined non-admin users (team events: members of active teams).
 * solvedCount / lastSolvedAt: correct solves only (first_blood, success), never hint or fail rows.
 */
export async function standings(eventId: string): Promise<{ teams: Standing[]; individuals: Standing[] }> {
  const event = await prisma.event.findUniqueOrThrow({ where: { id: eventId }, select: { type: true } });
  type Row = {
    id: string;
    name: string;
    team_id: string | null;
    team_name: string | null;
    score: number;
    reached_at: Date | null;
    solved_count: number;
    last_solved_at: Date | null;
  };
  const ledger = `
    WITH ledger AS (
      SELECT st.score, st.created_at, st.user_id, st.team_id, st.status IN ('first_blood', 'success') AS solve
      FROM score_transactions st
      JOIN event_challenges ec ON ec.id = st.event_challenge_id AND ec.status = 'active'
      JOIN users u ON u.id = st.user_id AND NOT ('admin'::"UserRole" = ANY(u.roles))
      WHERE st.event_id = $1::uuid
    )`;
  const order = `ORDER BY score DESC, reached_at ASC NULLS LAST, name ASC`;
  const individuals = await prisma.$queryRawUnsafe<Row[]>(
    `${ledger}
     SELECT u.id, COALESCE(NULLIF(u.display_name, ''), u.username, 'ผู้เล่น') AS name, t.id AS team_id, t.name AS team_name,
            COALESCE((SELECT SUM(l.score) FROM ledger l WHERE l.user_id = u.id), 0)::int AS score,
            (SELECT MAX(l.created_at) FROM ledger l WHERE l.user_id = u.id AND l.score <> 0) AS reached_at,
            (SELECT COUNT(*) FROM ledger l WHERE l.user_id = u.id AND l.solve)::int AS solved_count,
            (SELECT MAX(l.created_at) FROM ledger l WHERE l.user_id = u.id AND l.solve) AS last_solved_at
     FROM event_roles er
     JOIN users u ON u.id = er.user_id AND u.status = 'active' AND NOT ('admin'::"UserRole" = ANY(u.roles))
     LEFT JOIN team_members tm ON tm.event_id = er.event_id AND tm.user_id = u.id
     LEFT JOIN teams t ON t.id = tm.team_id AND t.status = 'active'
     WHERE er.event_id = $1::uuid AND er.status = 'active' AND er.role = 'competitor' AND ($2 = 'solo' OR t.id IS NOT NULL)
     ${order}`,
    eventId,
    event.type,
  );
  const teams =
    event.type === "team"
      ? await prisma.$queryRawUnsafe<Row[]>(
          `${ledger}
           SELECT t.id, t.name, t.id AS team_id, t.name AS team_name,
                  COALESCE((SELECT SUM(l.score) FROM ledger l WHERE l.team_id = t.id), 0)::int AS score,
                  (SELECT MAX(l.created_at) FROM ledger l WHERE l.team_id = t.id AND l.score <> 0) AS reached_at,
                  (SELECT COUNT(*) FROM ledger l WHERE l.team_id = t.id AND l.solve)::int AS solved_count,
                  (SELECT MAX(l.created_at) FROM ledger l WHERE l.team_id = t.id AND l.solve) AS last_solved_at
           FROM teams t WHERE t.event_id = $1::uuid AND t.status = 'active'
           ${order}`,
          eventId,
        )
      : [];
  const ranked = (rows: Row[]): Standing[] =>
    rows.map((r, i) => ({
      id: r.id,
      name: r.name,
      teamId: r.team_id,
      teamName: r.team_name,
      score: r.score,
      reachedAt: r.reached_at,
      solvedCount: r.solved_count,
      lastSolvedAt: r.last_solved_at,
      rank: i + 1,
    }));
  return { teams: ranked(teams), individuals: ranked(individuals) };
}

/** Logged-in scoreboard: participants and admins only (B-28). */
export async function scoreboard(user: User, eventId: string) {
  const event = await loadEvent(eventId);
  if (!isAdmin(user) && !(await membership(user.id, eventId)).joined) throw err.notJoined();
  return { event: { ...eventPublic(event), phase: phaseOf(event) }, ...(await standings(eventId)) };
}

/** Events anyone may see: active and inside the publish window (B-28, T-39). */
const publishedWhere = (now = new Date()) => ({ ...active, publishStartedAt: { lte: now }, publishEndedAt: { gte: now } });

/**
 * Published events with entrant count, published challenge count and current leader.
 * Fixed cost: 3 queries whatever the number of events (events, challenge groupBy, one leaders query).
 * The leaders query mirrors standings() (same filters, same ORDER BY) for many events at once.
 */
export async function publicEvents() {
  const events = await prisma.event.findMany({ where: publishedWhere(), orderBy: { startedAt: "desc" } });
  const ids = events.map((e) => e.id);
  type Lead = { event_id: string; name: string; score: number; reached_at: Date | null; entrants: number };
  const [challenges, leads] = await Promise.all([
    prisma.eventChallenge.groupBy({ by: ["eventId"], where: { eventId: { in: ids }, ...active, challenge: active }, _count: true }),
    prisma.$queryRawUnsafe<Lead[]>(
      `WITH ledger AS (
         SELECT st.event_id, st.score, st.created_at, st.user_id, st.team_id
         FROM score_transactions st
         JOIN event_challenges ec ON ec.id = st.event_challenge_id AND ec.status = 'active'
         JOIN users u ON u.id = st.user_id AND NOT ('admin'::"UserRole" = ANY(u.roles))
         WHERE st.event_id = ANY($1::uuid[])
       ), entrants AS (
         SELECT t.event_id, t.id, t.name, true AS team
         FROM teams t JOIN events e ON e.id = t.event_id AND e.type = 'team'
         WHERE t.event_id = ANY($1::uuid[]) AND t.status = 'active'
         UNION ALL
         SELECT er.event_id, u.id, COALESCE(NULLIF(u.display_name, ''), u.username, 'ผู้เล่น'), false
         FROM event_roles er
         JOIN events e ON e.id = er.event_id AND e.type = 'solo'
         JOIN users u ON u.id = er.user_id AND u.status = 'active' AND NOT ('admin'::"UserRole" = ANY(u.roles))
         WHERE er.event_id = ANY($1::uuid[]) AND er.status = 'active' AND er.role = 'competitor'
       ), scored AS (
         SELECT en.event_id, en.name, COALESCE(SUM(l.score), 0)::int AS score, MAX(l.created_at) FILTER (WHERE l.score <> 0) AS reached_at
         FROM entrants en
         LEFT JOIN ledger l ON l.event_id = en.event_id AND (CASE WHEN en.team THEN l.team_id ELSE l.user_id END) = en.id
         GROUP BY en.event_id, en.id, en.name
       )
       SELECT DISTINCT ON (event_id) event_id, name, score, reached_at, (COUNT(*) OVER (PARTITION BY event_id))::int AS entrants
       FROM scored
       ORDER BY event_id, score DESC, reached_at ASC NULLS LAST, name ASC`,
      ids,
    ),
  ]);
  const challengeCount = new Map(challenges.map((c) => [c.eventId, c._count]));
  const lead = new Map(leads.map((l) => [l.event_id, l]));
  return events.map((e) => {
    const l = lead.get(e.id);
    return {
      ...eventPublic(e),
      phase: phaseOf(e),
      teamCount: l?.entrants ?? 0,
      challengeCount: challengeCount.get(e.id) ?? 0,
      leader: l && l.reached_at ? { name: l.name, score: l.score } : null, // nobody has scored yet -> no leader
    };
  });
}

export async function publicScoreboard(eventId: string) {
  const event = await prisma.event.findFirst({ where: { id: eventId, ...publishedWhere() } });
  if (!event) throw notFound("การแข่งขัน");
  const team = event.type === "team";
  const [table, bloods] = await Promise.all([
    standings(eventId),
    // Holder must be someone the board shows: active team (team events) / active player, never an admin.
    prisma.scoreTransaction.findMany({
      where: {
        eventId,
        status: "first_blood",
        eventChallenge: { ...active, challenge: active },
        user: { NOT: { roles: { has: "admin" } }, ...(team ? {} : { status: "active", eventRoles: { some: { eventId, role: "competitor", status: "active" } } }) },
        ...(team ? { team: { status: "active" } } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: {
        createdAt: true,
        team: { select: { name: true } },
        user: { select: { name: true, username: true } },
        eventChallenge: { select: { challenge: { select: { name: true, category: { select: { name: true } } } } } },
      },
    }),
  ]);
  return {
    event: { ...eventPublic(event), phase: phaseOf(event) },
    ...table,
    firstBloods: bloods.map((b) => ({
      challengeName: b.eventChallenge.challenge.name,
      category: b.eventChallenge.challenge.category?.name ?? null,
      holderName: team ? b.team!.name : displayName(b.user),
      at: b.createdAt,
    })),
  };
}

// ---------------------------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------------------------

export async function board(user: User, eventId: string) {
  const g = await playerGate(user, eventId);
  const ecs = await prisma.eventChallenge.findMany({
    where: { eventId, ...active, challenge: active },
    include: {
      challenge: {
        include: { category: true, resources: { where: active, select: { id: true, fileName: true, size: true }, orderBy: { fileName: "asc" } } },
      },
    },
  });
  const ids = ecs.map((e) => e.id);
  const owner = g.event.type === "team" ? { teamId: g.teamId ?? "00000000-0000-0000-0000-000000000000" } : { userId: user.id, teamId: null };
  const [solves, mySolves, myHints, table] = await Promise.all([
    prisma.scoreTransaction.groupBy({ by: ["eventChallengeId"], where: { eventChallengeId: { in: ids }, status: { in: ["first_blood", "success"] } }, _count: true }),
    prisma.scoreTransaction.findMany({ where: { eventChallengeId: { in: ids }, status: { in: ["first_blood", "success"] }, ...owner }, select: { eventChallengeId: true } }),
    prisma.scoreTransaction.findMany({ where: { eventChallengeId: { in: ids }, type: "hint", ...owner }, select: { eventChallengeId: true } }),
    standings(eventId),
  ]);
  const solveCount = new Map(solves.map((s) => [s.eventChallengeId, s._count]));
  const solved = new Set(mySolves.map((s) => s.eventChallengeId));
  const hinted = new Set(myHints.map((s) => s.eventChallengeId));

  // Categories sorted by name so the channel color matches every other view (DESIGN.md).
  const categories = [...new Set(ecs.map((e) => e.challenge.category?.name ?? "อื่น ๆ"))].sort((a, b) => a.localeCompare(b));
  const me = table.individuals.find((r) => r.id === user.id) ?? null;
  const team = g.teamId ? (table.teams.find((r) => r.id === g.teamId) ?? null) : null;

  return {
    event: { ...eventPublic(g.event), phase: phaseOf(g.event) },
    preview: g.admin,
    me: me && { score: me.score, rank: me.rank, of: table.individuals.length },
    team: team && { name: team.name, score: team.score, rank: team.rank, of: table.teams.length },
    categories,
    challenges: ecs
      .map((ec) => {
        const c = ec.challenge;
        const unlocked = hinted.has(ec.id) || g.admin;
        return {
          id: ec.id,
          name: c.name,
          description: c.description,
          category: c.category?.name ?? "อื่น ๆ",
          hardLevel: c.hardLevel,
          answerType: c.answerType,
          challengeUrl: c.challengeUrl,
          successScore: ec.successScore,
          firstBloodScore: ec.firstBloodScore,
          hintScore: ec.hintScore,
          failScore: ec.failScore,
          solves: solveCount.get(ec.id) ?? 0,
          solved: solved.has(ec.id),
          hasHint: c.hint.trim() !== "",
          hint: unlocked && c.hint.trim() !== "" ? c.hint : null, // B-25: only my own / my team's unlock
          files: c.resources,
        };
      })
      .sort((a, b) => a.category.localeCompare(b.category) || a.successScore - b.successScore || a.name.localeCompare(b.name)),
  };
}

// ---------------------------------------------------------------------------------------------
// Flag submission and hints
// ---------------------------------------------------------------------------------------------

// shortcut: in-memory per-process window; resets on restart and is not shared between API instances. Move to Redis/DB when the API scales out.
const attempts = new Map<string, number[]>();
export function rateLimited(key: string, now = Date.now()) {
  const recent = (attempts.get(key) ?? []).filter((t) => now - t < SUBMIT_LIMIT.windowMs);
  const limited = recent.length >= SUBMIT_LIMIT.max;
  if (!limited) recent.push(now);
  attempts.set(key, recent);
  if (attempts.size > 50_000) for (const [k, v] of attempts) if (!v.some((t) => now - t < SUBMIT_LIMIT.windowMs)) attempts.delete(k);
  return limited;
}

async function playableChallenge(user: User, eventId: string, ecId: string) {
  const g = await playerGate(user, eventId);
  // B-13: the challenge must belong to this event and be active (T-26, T-47).
  const ec = await prisma.eventChallenge.findFirst({ where: { id: ecId, eventId, ...active, challenge: active }, include: { challenge: true } });
  if (!ec) throw notFound("โจทย์");
  if (!g.admin && g.event.endedAt < new Date()) throw err.ended();
  return { ...g, ec };
}

export type SubmitResult = { result: "first_blood" | "success" | "fail" | "already_solved"; score: number; preview: boolean };

/** Tells ctf-events about a committed solve (docs/pubsub-events.md). Never throws: the solve already counts. */
async function publishSolve(id: string) {
  if (!env.PUBSUB_TOPIC) return;
  try {
    const row = await prisma.scoreTransaction.findUniqueOrThrow({
      where: { id },
      select: {
        status: true, score: true, createdAt: true, event: true,
        team: { select: { id: true, name: true } },
        user: { select: { id: true, name: true, username: true } },
        eventChallenge: { select: { id: true, challenge: { select: { name: true, category: { select: { name: true } } } } } },
      },
    });
    if (!phaseOf(row.event).published) return; // hidden events must not leak
    const { challenge } = row.eventChallenge;
    await publish({
      id,
      result: row.status,
      occurredAt: row.createdAt,
      event: { id: row.event.id, name: row.event.name },
      challenge: { id: row.eventChallenge.id, name: challenge.name, category: challenge.category?.name ?? null },
      solver: row.team ? { type: "team", ...row.team } : { type: "solo", id: row.user.id, name: displayName(row.user) },
      score: row.score,
    });
  } catch (e) {
    console.error("publishSolve failed", id, (e as Error)?.message);
  }
}

export async function submitFlag(user: User, eventId: string, ecId: string, answer: string): Promise<SubmitResult> {
  const { event, ec, teamId, admin } = await playableChallenge(user, eventId, ecId);
  const correct = isCorrectAnswer(ec.challenge, answer, event.flagPrefix);
  // Admins check flags without touching the ledger, so they never steal first blood (B-19).
  if (admin) return { result: correct ? "success" : "fail", score: 0, preview: true };
  if (rateLimited(`${user.id}:${ec.id}`)) throw new ApiError(429, "RATE_LIMITED", "ส่งคำตอบถี่เกินไป รอสักครู่แล้วลองใหม่");

  const owner = event.type === "team" ? { teamId: teamId! } : { userId: user.id, teamId: null };
  const base = { type: "answer" as const, eventId, eventChallengeId: ec.id, userId: user.id, teamId: owner.teamId, answer };
  let solveId = "";
  try {
    const result = await prisma.$transaction(async (tx) => {
      // One submission at a time per (challenge, solver): makes "already solved?" + insert atomic,
      // so a wrong answer racing a teammate's solve is never penalised.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`${ec.id}:${owner.teamId ?? user.id}`}))`;
      const done = await tx.scoreTransaction.findFirst({ where: { eventChallengeId: ec.id, status: { in: ["first_blood", "success"] }, ...owner } });
      if (done) return { result: "already_solved", score: 0, preview: false } satisfies SubmitResult;
      if (!correct) {
        await tx.scoreTransaction.create({ data: { ...base, status: "fail", score: ec.failScore } });
        return { result: "fail", score: ec.failScore, preview: false } satisfies SubmitResult;
      }
      // First blood = bonus on top of success (PO decision). The partial unique index decides the race.
      await tx.$executeRawUnsafe("SAVEPOINT first_blood");
      try {
        const score = ec.successScore + ec.firstBloodScore;
        solveId = (await tx.scoreTransaction.create({ data: { ...base, status: "first_blood", score } })).id;
        return { result: "first_blood", score, preview: false } satisfies SubmitResult;
      } catch (e) {
        if (!isUniqueViolation(e, "score_tx_first_blood_uq")) throw e;
        await tx.$executeRawUnsafe("ROLLBACK TO SAVEPOINT first_blood");
      }
      solveId = (await tx.scoreTransaction.create({ data: { ...base, status: "success", score: ec.successScore } })).id;
      return { result: "success", score: ec.successScore, preview: false } satisfies SubmitResult;
    });
    // Awaited: Cloud Run throttles the CPU once the response is sent.
    if (solveId) await publishSolve(solveId);
    return result;
  } catch (e) {
    // Backstop: the solve index fired anyway (e.g. a row written outside this flow).
    if (isUniqueViolation(e, "score_tx_team_solve_uq") || isUniqueViolation(e, "score_tx_user_solve_uq"))
      return { result: "already_solved", score: 0, preview: false };
    if (e instanceof ApiError) throw e;
    // Never let a driver error (which could echo the flag) reach the generic logger.
    console.error("submitFlag failed", (e as { code?: string })?.code ?? (e as Error)?.name);
    throw new ApiError(500, "INTERNAL", "ระบบขัดข้อง ลองใหม่อีกครั้ง");
  }
}

export async function unlockHint(user: User, eventId: string, ecId: string) {
  const { event, ec, teamId, admin } = await playableChallenge(user, eventId, ecId);
  const hint = ec.challenge.hint;
  if (hint.trim() === "") throw conflict("NO_HINT", "โจทย์นี้ไม่มีคำใบ้"); // B-23
  if (admin) return { hint, charged: 0 };
  const owner = event.type === "team" ? { teamId: teamId! } : { userId: user.id, teamId: null };
  const existing = await prisma.scoreTransaction.findFirst({ where: { eventChallengeId: ec.id, type: "hint", ...owner } });
  if (existing) return { hint, charged: 0 }; // R-31
  try {
    await prisma.scoreTransaction.create({
      data: { type: "hint", status: "hint", score: ec.hintScore, answer: "", eventId, eventChallengeId: ec.id, userId: user.id, teamId: owner.teamId },
    });
    return { hint, charged: ec.hintScore };
  } catch (e) {
    if (isUniqueViolation(e, "score_tx_team_hint_uq") || isUniqueViolation(e, "score_tx_user_hint_uq")) return { hint, charged: 0 };
    throw e;
  }
}

function displayName(u: { name: string; username: string | null }) {
  return u.name || u.username || "ผู้เล่น";
}
