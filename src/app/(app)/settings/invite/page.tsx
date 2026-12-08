import { appUrl } from "@/lib/site-host";
import { isShellAgent } from "@/lib/shell-route";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { Card } from "@/components/ui/surface";
import { requireUser } from "@/server/auth/current-user";
import { getDb } from "@/server/db/client";
import { inviteCodeFor, invitedCount, inviteLink } from "@/server/services/invites";
import { friendCounts } from "@/server/services/waitlist";
import { SettingsHeader } from "../settings-header";
import { InviteShare } from "./invite-share";
import { FeedbackCard } from "./feedback-card";

export const metadata: Metadata = { title: "Invite and feedback" };

export default async function InvitePage() {
  const user = await requireUser();
  const db = getDb();
  const [code, joined, counted] = [await inviteCodeFor(db, user.id), await invitedCount(db, user.id), await friendCounts(db, user.id)];
  const h = await headers();
  const host = h.get("host") ?? h.get("x-forwarded-host") ?? "localhost";
  const proto = h.get("x-forwarded-proto") ?? (/^(localhost|127\.)/.test(host) ? "http" : "https");
  // The site's own address (APP_URL), never whatever host a request names; only a local run without APP_URL reads the host.
  // Inside the iPhone app the page runs from the same address, but the link someone copies must always be the https one (the audit,
  // 2026-12-08: a local http address was offered to copy), so there it is built from APP_URL alone, whatever the request says.
  const inApp = isShellAgent(h.get("user-agent"));
  const origin = inApp || process.env.APP_URL?.trim() || process.env.VERCEL_ENV === "production" ? appUrl() : `${proto}://${host}`;
  const link = inviteLink(code, origin);
  return (
    <div className="flex flex-col gap-5">
      <SettingsHeader title="Invite and feedback" />
      <Card className="p-6">
        <h2 className="font-display text-[1.625rem] leading-tight font-medium tracking-tight">Share Skylings with friends</h2>
        <p className="mt-2 text-[0.9375rem] leading-relaxed text-text-2">
          Send your link. Friends who sign up show here. A friend counts once they confirm their email, and each one can move you up a place on the waitlist, up
          to 10 places a day.
        </p>
        <InviteShare link={link} firstName={user.name.split(" ")[0]} />
      </Card>
      <Card className="flex flex-col gap-3 p-5">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[0.9375rem] text-text-2">Joined with your link</span>
          <span className="tabular font-display text-[1.75rem] leading-none font-medium" data-testid="invite-joined">
            {joined}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[0.9375rem] text-text-2">Confirmed their email (counted)</span>
          <span className="tabular font-display text-[1.75rem] leading-none font-medium" data-testid="invite-confirmed">
            {counted.friends}
          </span>
        </div>
      </Card>
      <FeedbackCard />
    </div>
  );
}
