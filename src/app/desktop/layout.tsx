import type { Metadata } from "next";
import { assistantProfile } from "@/lib/assistant";
import { aiAllowed } from "@/lib/ai-consent";
import { requireUser } from "@/server/auth/current-user";
import { DesktopShell } from "@/components/desktop/desktop-shell";
import { Toaster } from "@/components/ui/toaster";
import { currentInstant } from "@/lib/dates";
import { resolveSkyling } from "@/lib/skyling-now";

export const metadata: Metadata = { title: "Skylings", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * The windows of LifeFlow for Mac (ADR 0036): the app's own pages and components with no shell chrome, on a transparent
 * background so the desktop shows through. Signed out, requireUser sends to /login, which the Mac app catches and turns into
 * its own "Connect" window.
 */
export default async function DesktopLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  const tz = user.timezone ?? "UTC";
  return (
    <DesktopShell
      name={assistantProfile(user.preferences, user.timezone).name}
      firstName={user.name.split(" ")[0]}
      aiConsent={aiAllowed(user.preferences)}
      tz={tz}
      companion={user.preferences?.companion}
      skyling={resolveSkyling(user.preferences?.companion, tz, currentInstant())}
    >
      {/* the page is see-through: the window, not the page, is what has a shape */}
      <style>{`html,body{background:transparent!important}`}</style>
      {children}
      <Toaster />
    </DesktopShell>
  );
}
