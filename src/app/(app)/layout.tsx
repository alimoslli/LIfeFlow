import { aiAllowed } from "@/lib/ai-consent";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { assistantProfile } from "@/lib/assistant";
import { lifeAreas } from "@/lib/life";
import { headers } from "next/headers";
import { requireUser, waitingNow } from "@/server/auth/current-user";
import { withUser } from "@/server/db/with-user";
import { unreadCount } from "@/server/services/proactive/engine";
import { activeAnnouncement } from "@/server/services/announcements";
import { getDb } from "@/server/db/client";
import { AnnouncementBanner } from "@/components/shell/announcement-banner";
import { currentInstant } from "@/lib/dates";
import { adminIfAny } from "@/server/auth/require-admin";
import { TellTheTeam } from "@/components/shell/tell-the-team";

const ACCOUNT_PAGES = ["/settings/profile", "/settings/security", "/settings/data"];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser({ account: true });
  const path = (await headers()).get("x-lf-path") ?? "";
  // On the waitlist (the owner's switch on): only their account, security and privacy pages; the rest waits. Sign-up comes
  // straight here (owner, 2026-11-21), so this is checked before setup. The pages' own data calls refuse them too; this only
  // sends them to their place in line.
  if (await waitingNow(user)) {
    if (!ACCOUNT_PAGES.some((p) => path === p || path.startsWith(`${p}/`))) redirect("/waitlist");
  } else if (user.preferences?.onboarding === "pending") {
    // setup happens on Today itself (owner, 2026-11-12), so the rest of the app waits
    if (path && path !== "/") redirect("/");
  }
  // two reads on their own connections (neither is inside the other's transaction): asked together, not one after the other
  const [unread, announcement, owner] = await Promise.all([
    withUser(user.id, (s) => unreadCount(s)).catch(() => 0),
    activeAnnouncement(getDb()),
    // Tell the team (HQ Track 1 step 7): decided here, so nobody but the owner gets any of it in their page.
    adminIfAny(),
  ]);
  const renderedAt = currentInstant().getTime();
  return (
    <AppShell
      user={{ id: user.id, name: user.name, email: user.email, accountKind: user.accountKind, timezone: user.timezone }}
      tour={user.preferences?.tour === "pending"}
      settingUp={user.preferences?.onboarding === "pending"}
      assistantName={assistantProfile(user.preferences, user.timezone).name}
      assistantNamed={assistantProfile(user.preferences, user.timezone).named}
      companion={user.preferences?.companion}
      aiConsent={aiAllowed(user.preferences)}
      moneyLock={user.preferences?.moneyLock?.enabled === true}
      unread={unread}
      areas={lifeAreas(user.preferences?.lifeStage)}
      renderedAt={renderedAt}
    >
      {announcement && <AnnouncementBanner a={announcement} />}
      {children}
      {owner && <TellTheTeam />}
    </AppShell>
  );
}
