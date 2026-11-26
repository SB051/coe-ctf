import { PublicShell } from "@/components/shells/public-shell";
import { getSession } from "@/lib/session";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  return <PublicShell user={await getSession()}>{children}</PublicShell>;
}
