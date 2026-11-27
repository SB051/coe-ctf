import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ScoreboardView } from "@/features/play/scoreboard-view";
import { serverApi } from "@/lib/api-server";

export const metadata: Metadata = { title: "ตารางคะแนน" };

/** Projector view: no login, published events only (404 otherwise, T-39). */
export default async function PublicScoreboard({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { api } = await serverApi();
  const { data } = await api.public.events({ id }).scoreboard.get();
  if (!data) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
      <ScoreboardView initial={data} source="public" />
    </div>
  );
}
