import { PlayerShell } from "@/components/shells/player-shell";
import { requireUser } from "@/lib/session";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return <PlayerShell user={await requireUser()}>{children}</PlayerShell>;
}
