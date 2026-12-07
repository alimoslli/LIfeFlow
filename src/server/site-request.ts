import "server-only";
import { headers } from "next/headers";
import { cleanHost } from "@/lib/hq-host";
import { classifyHost, siteConfigFrom, type HostClass } from "@/lib/site-host";

/** Which of our names this request came in on, or null while SITE_HOST is off (then every page behaves as before). */
export async function requestHostClass(): Promise<HostClass | null> {
  const cfg = siteConfigFrom();
  if (!cfg) return null;
  const h = await headers();
  return classifyHost(cleanHost(h.get("x-forwarded-host") ?? h.get("host")), cfg);
}
