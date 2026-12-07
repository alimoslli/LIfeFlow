"use server";
import { cookies } from "next/headers";
import { getDb } from "@/server/db/client";
import { requireUser } from "@/server/auth/current-user";
import { DesktopConnectError, isCodeChallenge, isDesktopState, mintDesktopCode } from "@/server/auth/desktop-connect";
import { SESSION_COOKIE } from "@/server/auth/sessions";
import { enforceRateLimit } from "@/server/http";

/** Mints the one-time code for LifeFlow on this Mac and returns the lifeflow:// link that hands it over. Runs only on the person's tap. */
export async function connectDesktopAction(challenge: string, state: string): Promise<{ href?: string; error?: string }> {
  const user = await requireUser();
  if (!isCodeChallenge(challenge) || !isDesktopState(state)) return { error: "This link isn't complete. Open Skylings on your Mac and try again." };
  try {
    await enforceRateLimit(`desktop-mint:${user.id}`, 10, 900);
    const code = await mintDesktopCode(getDb(), user.id, (await cookies()).get(SESSION_COOKIE)?.value ?? "", challenge);
    return { href: `lifeflow://auth?code=${encodeURIComponent(code)}&state=${encodeURIComponent(state)}` };
  } catch (e) {
    if (e instanceof DesktopConnectError) return { error: "This sign-in can't connect the Mac app. Sign out, then sign in again with your password and code." };
    return { error: "That didn't work. Please try again in a few minutes." };
  }
}
