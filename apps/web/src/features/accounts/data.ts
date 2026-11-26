import { notFound } from "next/navigation";
import { serverApi } from "@/lib/api-server";

/** Profile of the signed-in user (the (app) layout already required a session). */
export async function loadProfile() {
  const { api } = await serverApi();
  const { data } = await api.profile.get();
  if (!data) notFound();
  return data;
}

export async function loadOrganizations() {
  const { api } = await serverApi();
  const { data } = await api.organizations.get();
  return data ?? [];
}

export type Profile = Awaited<ReturnType<typeof loadProfile>>;
export type OrganizationOption = Awaited<ReturnType<typeof loadOrganizations>>[number];
