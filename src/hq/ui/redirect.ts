import { redirect } from "next/navigation";
import { requireAdmin } from "@/server/auth/require-admin";

/**
 * HQ is one screen (owner, 2026-11-29; ONE-SCREEN.md): the old Room, Team, Work and More tabs are gone. Their addresses
 * check the owner first (anyone else gets the 404) and then land on /hq, keeping the query string.
 */
export async function toOneScreen(searchParams: Promise<Record<string, string | string[] | undefined>>, extra: Record<string, string> = {}): Promise<never> {
  await requireAdmin();
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(await searchParams)) for (const one of Array.isArray(v) ? v : v === undefined ? [] : [v]) q.append(k, one);
  for (const [k, v] of Object.entries(extra)) q.set(k, v);
  const s = q.toString();
  // A person's sheet lives on the Team page.
  const base = q.has("desk") ? "/hq/team" : "/hq";
  redirect(s ? `${base}?${s}` : base);
}
