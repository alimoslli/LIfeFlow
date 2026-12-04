import { env } from "../env";
import { isAdminEmail } from "../auth/admin";
import type { Database } from "../db/client";
import type { UserPreferences } from "../db/schema";
import { updatePreferences } from "./accounts";
import { ServiceError } from "./errors";

/**
 * Which live-voice model a person's calls use (owner's yes, 2026-12-04; ADR 0035 addendum). The main model, unless this is an admin
 * account (ADMIN_EMAILS, a standard account, not the demo) that turned on "Lighter voice (test)" and OPENAI_REALTIME_MODEL_TRY is set.
 * A forged preference for anyone else is ignored here, at call start, so nobody else can reach the try model.
 */
export function canTryVoice(u: { email: string; accountKind: "standard" | "demo" }, e = env()): boolean {
  return !!e.OPENAI_REALTIME_MODEL_TRY && u.accountKind === "standard" && isAdminEmail(u.email);
}

/** Saves the switch. Refused for anyone who isn't an admin account, and when no try model is set (then the feature doesn't exist). */
export async function setVoiceTry(
  db: Database,
  u: { id: string; email: string; accountKind: "standard" | "demo"; preferences?: UserPreferences },
  on: boolean,
  e = env(),
) {
  if (!canTryVoice(u, e)) throw new ServiceError("That isn't available.");
  await updatePreferences(db, u.id, { jarvis: { ...u.preferences?.jarvis, voiceTry: on } });
}

export function voiceModelFor(u: { email: string; accountKind: "standard" | "demo"; preferences?: UserPreferences }, e = env()): string {
  return canTryVoice(u, e) && u.preferences?.jarvis?.voiceTry === true ? e.OPENAI_REALTIME_MODEL_TRY! : e.OPENAI_REALTIME_MODEL;
}
