import { headers } from "next/headers";
import { cleanHost } from "@/lib/hq-host";
import { robotsFor, siteConfigFrom } from "@/lib/site-host";

export const dynamic = "force-dynamic";

/** robots.txt per host (docs/backlog/2026-12-07-rename-and-domain-move.md, 1.3). While SITE_HOST is off there is no file, as before. */
export async function GET() {
  const h = await headers();
  const body = robotsFor(cleanHost(h.get("x-forwarded-host") ?? h.get("host")), siteConfigFrom());
  if (body === null) return new Response("Not found", { status: 404 });
  return new Response(body, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
