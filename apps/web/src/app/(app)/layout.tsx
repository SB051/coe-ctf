import { redirect } from "next/navigation";
import { PlayerShell } from "@/components/shells/player-shell";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // /setup and /profile/password live in the (account) group, so these never loop.
  if (user.mustChangePassword) redirect("/profile/password");
  if (!user.name.trim()) redirect("/setup");
  return <PlayerShell user={user}>{children}</PlayerShell>;
}
