import { headers } from "next/headers";
import { cleanHost } from "@/lib/hq-host";
import { siteConfigFrom, sitemapFor } from "@/lib/site-host";

export const dynamic = "force-dynamic";

/** The website's sitemap, on the website's host only; every other host, and the switch off, answers 404. */
export async function GET() {
  const h = await headers();
  const body = sitemapFor(cleanHost(h.get("x-forwarded-host") ?? h.get("host")), siteConfigFrom());
  if (body === null) return new Response("Not found", { status: 404 });
  return new Response(body, { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
}
