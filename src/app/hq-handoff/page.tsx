import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { getDb } from "@/server/db/client";
import { hqHostFrom, hqOrigin } from "@/lib/hq-host";
import { onHqHost } from "@/server/auth/hq-request";
import { HandoffError, mintHqHandoff } from "@/server/auth/hq-handoff";
import { requireAdmin } from "@/server/auth/require-admin";
import { SESSION_COOKIE } from "@/server/auth/sessions";
import { HandoffForm } from "./handoff-form";

export const metadata: Metadata = { title: "Opening Headquarters", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/**
 * Sign in to Headquarters through LifeFlow (owner's yes, 2026-12-01), for a phone with no passkey yet. Owner-only (a 404 for
 * anyone else, and for a session that skipped the second step): it mints a one-time handoff and sends the browser to the HQ
 * address with it in a form post, never in the address.
 */
export default async function HqHandoffPage() {
  const hq = hqHostFrom();
  if (!hq || (await onHqHost())) notFound();
  const admin = await requireAdmin();
  let token: string;
  try {
    token = await mintHqHandoff(getDb(), admin.id, (await cookies()).get(SESSION_COOKIE)?.value ?? "");
  } catch (e) {
    if (e instanceof HandoffError) notFound();
    throw e;
  }
  return <HandoffForm action={`${hqOrigin(hq)}/api/hq-auth/handoff`} token={token} />;
}
