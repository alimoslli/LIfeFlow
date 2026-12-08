import { WidgetStageLoader } from "@/components/widget/widget-stage-loader";
import { aiAllowed } from "@/lib/ai-consent";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/shell/app-shell";
import { lifeSlot } from "@/lib/life";
import { assistantProfile } from "@/lib/assistant";
import { headers } from "next/headers";
import { requireUser, waitingNow } from "@/server/auth/current-user";
import { withUser } from "@/server/db/with-user";
import { lifeSlotFor } from "@/server/services/life-slot";
import { series } from "@/server/db/series";
import { unreadCount } from "@/server/services/proactive/engine";
import { activeAnnouncement } from "@/server/services/announcements";
import { getDb } from "@/server/db/client";
import { AnnouncementBanner } from "@/components/shell/announcement-banner";
import { currentInstant } from "@/lib/dates";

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
  // the dock's life place is read from their own records (School, Work or none), with the saved life stage as the fallback
  const [mine, announcement] = await Promise.all([
    withUser(user.id, async (s) => {
      const [unread, slot] = await series(
        () => unreadCount(s),
        () => lifeSlotFor(s, user.preferences?.lifeStage),
      );
      return { unread, slot };
    }).catch(() => ({ unread: 0, slot: lifeSlot({ school: false, work: false }, user.preferences?.lifeStage) })),
    activeAnnouncement(getDb()),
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
      unread={mine.unread}
      slot={mine.slot}
      renderedAt={renderedAt}
    >
      {announcement && <AnnouncementBanner a={announcement} />}
      {children}
      <WidgetStageLoader companion={user.preferences?.companion} />
    </AppShell>
  );
}
