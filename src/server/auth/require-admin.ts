import "server-only";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { HQ_SIGN_IN } from "@/lib/hq-host";
import { onHqHost } from "./hq-request";
import { getDb } from "../db/client";
import { adminFor, type Admin } from "./admin";
import { getSessionUser } from "./current-user";
import { SESSION_COOKIE, sessionSkippedSecondStep } from "./sessions";

/** The owner for this request, or null: a listed admin whose session did the full two steps (never a remembered phone or Google). */
export async function currentAdmin(): Promise<Admin | null> {
  const user = await getSessionUser();
  const admin = user ? await adminFor(getDb(), user.id) : null;
  if (!admin) return null;
  // A session that skipped the second step (a remembered phone, or Google) is never enough for the admin area.
  if (await sessionSkippedSecondStep(getDb(), (await cookies()).get(SESSION_COOKIE)?.value ?? "")) return null;
  return admin;
}

/**
 * Every /admin page and every admin action calls this first (never rely on a layout alone). Anyone who isn't the
 * owner, signed in or not, gets the same 404 as a page that doesn't exist. On Headquarters' own address (HQ_HOST) a visitor
 * who isn't the owner is sent to its sign-in screen instead (that address serves nothing else).
 */
export async function requireAdmin(): Promise<Admin> {
  const admin = await currentAdmin();
  if (!admin) {
    if (await onHqHost()) redirect(HQ_SIGN_IN);
    notFound();
  }
  return admin;
}
