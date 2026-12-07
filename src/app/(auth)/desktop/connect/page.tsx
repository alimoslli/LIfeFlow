import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/current-user";
import { isCodeChallenge, isDesktopState } from "@/server/auth/desktop-connect";
import { ConnectForm } from "./connect-form";

export const metadata: Metadata = { title: "Connect Skylings on your Mac", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Where LifeFlow for Mac sends the person to sign in (ADR 0036). Public in proxy.ts so the address keeps its query through the
 * sign-in; signed out, it goes to the normal sign-in and comes back here. Nothing is minted until the person taps Connect.
 */
export default async function DesktopConnectPage({ searchParams }: { searchParams: Promise<{ challenge?: string; state?: string }> }) {
  const { challenge, state } = await searchParams;
  if (!isCodeChallenge(challenge) || !isDesktopState(state)) {
    return (
      <div>
        <h1 className="font-display text-[2rem] leading-[1.1] font-medium tracking-tight">Open Skylings on your Mac.</h1>
        <p className="mt-2 text-[0.9375rem] text-muted">This link needs to come from the Mac app. Choose Connect there and it will bring you back here.</p>
      </div>
    );
  }
  if (!(await getSessionUser())) redirect(`/login?next=${encodeURIComponent(`/desktop/connect?challenge=${challenge}&state=${state}`)}`);
  return <ConnectForm challenge={challenge} state={state} />;
}
