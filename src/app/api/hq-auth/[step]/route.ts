import { headers } from "next/headers";
import { NextResponse } from "next/server";
import type { AuthenticationResponseJSON, RegistrationResponseJSON } from "@simplewebauthn/server";
import { adminFor } from "@/server/auth/admin";
import { currentAdmin } from "@/server/auth/require-admin";
import { clientIp, startSession } from "@/server/auth/current-user";
import { takeHqHandoff } from "@/server/auth/hq-handoff";
import { onHqHost } from "@/server/auth/hq-request";
import { setChallengeCookie, takeChallengeCookie } from "@/server/auth/passkey-http";
import {
  finishPasskeyAuthentication,
  finishPasskeyRegistration,
  PasskeyError,
  passkeyNameFrom,
  relyingParty,
  startPasskeyAuthentication,
  startPasskeyRegistration,
} from "@/server/auth/passkeys";
import { getDb } from "@/server/db/client";
import { withUser } from "@/server/db/with-user";
import { assertSameOrigin, enforceRateLimit, errorResponse, HttpError } from "@/server/http";
import { audit } from "@/server/services/audit";
import { hqHostFrom, hqOrigin, HQ_SIGN_IN } from "@/lib/hq-host";

export const dynamic = "force-dynamic";

/** Said for every refusal, so a stranger's passkey and an owner-less one look the same. */
const NEUTRAL = "That passkey couldn't be verified.";

/**
 * Headquarters' own sign-in (owner's yes, 2026-12-01). Only answers on the HQ address (HQ_HOST); anywhere else it is a 404.
 *   POST /api/hq-auth/options  → challenge for Face ID
 *   POST /api/hq-auth/verify   → checks the passkey, and only an owner gets a session (a passkey is the full two steps)
 *   POST /api/hq-auth/register-options and /register-verify  the owner, signed in here, adds a passkey for the new ID (owner-only, never anyone else)
 *   POST /api/hq-auth/handoff  → takes the one-time handoff from the main address (form post) and starts an HQ session
 */
export async function POST(req: Request, { params }: { params: Promise<{ step: string }> }) {
  try {
    const hq = hqHostFrom();
    if (!hq || !(await onHqHost())) throw new HttpError(404, "Not found");
    const { step } = await params;
    const ip = await clientIp();
    const db = getDb();
    if (step === "handoff") {
      // The token itself is the credential (secret, single use, 60 seconds), so no origin check: the form comes from the main address.
      try {
        await enforceRateLimit(`hq-handoff:ip:${ip}`, 20, 900);
      } catch {
        return NextResponse.redirect(new URL(`${HQ_SIGN_IN}?error=1`, hqOrigin(hq)), 303);
      }
      const form = await req.formData().catch(() => null);
      const token = form?.get("token");
      const taken = await takeHqHandoff(db, typeof token === "string" ? token : null);
      if (!taken) return NextResponse.redirect(new URL(`${HQ_SIGN_IN}?error=1`, hqOrigin(hq)), 303);
      // A fresh HQ-host session that did the full two steps on the main address (the handoff refuses one that skipped them).
      await startSession(taken.userId);
      await withUser(taken.userId, (s) => audit(s, "user", "auth.login", undefined, { ip, method: "hq-handoff" }));
      // The hand-off is the way in when no passkey works here, so it always offers to add one (skippable). Passkeys do not store the ID
      // they were made under, so "has one" cannot tell an old-address passkey from a current one; offering is the smallest safe choice
      // (no schema change). The page is owner-only and harmless to skip.
      return NextResponse.redirect(new URL("/hq/passkey", hqOrigin(hq)), 303);
    }
    assertSameOrigin(req);
    const rp = relyingParty(req.url);
    if (step === "options") {
      await enforceRateLimit(`hq-passkey-options:ip:${ip}`, 60, 900);
      const { options, token, expiresAt } = await startPasskeyAuthentication(db, rp, "passkey-login");
      await setChallengeCookie("passkey-login", token, expiresAt);
      return NextResponse.json({ options });
    }
    if (step === "register-options" || step === "register-verify") {
      // Only the owner's own HQ session (full two steps, an admin): the same check as every admin page.
      const admin = await currentAdmin();
      if (!admin) throw new HttpError(404, "Not found");
      await enforceRateLimit(`hq-passkey-register:${admin.id}`, 20, 3600);
      if (step === "register-options") {
        const { options, token, expiresAt } = await startPasskeyRegistration(db, admin.id, rp);
        await setChallengeCookie("passkey-register", token, expiresAt);
        return NextResponse.json({ options });
      }
      const body = (await req.json().catch(() => null)) as { response?: RegistrationResponseJSON } | null;
      if (!body?.response?.id) throw new HttpError(400, "Invalid request");
      const token = await takeChallengeCookie("passkey-register");
      let row;
      try {
        row = await finishPasskeyRegistration(db, admin.id, token, body.response, rp, passkeyNameFrom((await headers()).get("user-agent")));
      } catch (e) {
        if (e instanceof PasskeyError) throw new HttpError(400, e.message);
        throw e;
      }
      await withUser(admin.id, (s) => audit(s, "user", "auth.passkey_added", undefined, { name: row.name, door: "hq" }));
      return NextResponse.json({ ok: true, passkey: row });
    }
    if (step === "verify") {
      await enforceRateLimit(`hq-passkey-verify:ip:${ip}`, 30, 900);
      const body = (await req.json().catch(() => null)) as { response?: AuthenticationResponseJSON } | null;
      if (!body?.response?.id) throw new HttpError(400, "Invalid request");
      const token = await takeChallengeCookie("passkey-login");
      let r;
      try {
        r = await finishPasskeyAuthentication(db, "passkey-login", token, body.response, rp);
      } catch (e) {
        if (e instanceof PasskeyError) throw new HttpError(400, NEUTRAL);
        throw e;
      }
      // Anyone who isn't an owner gets the same answer as a wrong passkey, and no session.
      if (!(await adminFor(db, r.userId))) throw new HttpError(400, NEUTRAL);
      await startSession(r.userId);
      await withUser(r.userId, (s) => audit(s, "user", "auth.login", undefined, { ip, method: "passkey", door: "hq", passkey: r.name }));
      return NextResponse.json({ ok: true, next: "/" });
    }
    throw new HttpError(404, "Not found");
  } catch (e) {
    return errorResponse(e);
  }
}
