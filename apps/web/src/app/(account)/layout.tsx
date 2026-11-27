import { PlayerShell } from "@/components/shells/player-shell";
import { requireUser } from "@/lib/session";

/**
 * Pages a signed-in user must be able to reach before the (app) gate lets them in:
 * /setup (no display name yet) and /profile/password (admin reset, must change password).
 */
export default async function AccountLayout({ children }: { children: React.ReactNode }) {
  return <PlayerShell user={await requireUser()}>{children}</PlayerShell>;
}
