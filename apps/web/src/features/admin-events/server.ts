import { notFound } from "next/navigation";
import { cache } from "react";
import { serverApi } from "@/lib/api-server";

/** Event for the current request (layout + page share one call). 403/404 both render not-found. */
export const getEvent = cache(async (id: string) => {
  const { api } = await serverApi();
  const { data } = await api.admin.events({ id }).get();
  if (!data) notFound();
  return data;
});
