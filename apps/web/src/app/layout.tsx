import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Bai_Jamjuree, IBM_Plex_Mono, IBM_Plex_Sans_Thai } from "next/font/google";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const bai = Bai_Jamjuree({ subsets: ["thai", "latin"], weight: ["500", "600", "700"], variable: "--font-bai", display: "swap" });
const plexThai = IBM_Plex_Sans_Thai({ subsets: ["thai", "latin"], weight: ["400", "500", "600"], variable: "--font-plex-thai", display: "swap" });
const plexMono = IBM_Plex_Mono({ subsets: ["latin"], weight: ["400", "500"], variable: "--font-plex-mono", display: "swap" });

export const metadata: Metadata = {
  title: { default: "CoE CTF", template: "%s | CoE CTF" },
  description: "แข่ง CTF และเรียนความปลอดภัยไซเบอร์ ภาควิชาวิศวกรรมคอมพิวเตอร์",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Server knows the saved choice, so the first paint already has the right theme (no flash).
  const saved = (await cookies()).get("theme")?.value;
  const theme = saved === "light" || saved === "dark" ? saved : undefined;
  return (
    <html lang="th" data-theme={theme} className={`${bai.variable} ${plexThai.variable} ${plexMono.variable}`}>
      <body className="min-h-dvh antialiased">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
