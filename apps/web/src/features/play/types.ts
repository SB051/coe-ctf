import type { api } from "@/lib/api";

type Data<F extends (...args: never[]) => Promise<{ data: unknown }>> = NonNullable<Awaited<ReturnType<F>>["data"]>;
type ById = ReturnType<typeof api.events>;

export type EventListItem = Data<typeof api.events.get>[number];
export type EventDetail = Data<ById["get"]>;
export type BoardData = Data<ById["board"]["get"]>;
export type BoardChallenge = BoardData["challenges"][number];
export type ScoreboardData = Data<ById["scoreboard"]["get"]>;
export type Standing = ScoreboardData["individuals"][number];
export type PublicEvent = Data<typeof api.public.events.get>[number];
export type PublicScoreboardData = Data<ReturnType<typeof api.public.events>["scoreboard"]["get"]>;
