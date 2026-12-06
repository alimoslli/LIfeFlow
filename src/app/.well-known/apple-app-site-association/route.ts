import { aasa } from "@/server/auth/aasa";

export const dynamic = "force-dynamic";

/** Apple fetches this with no extension and expects JSON with no redirect. */
export function GET() {
  const body = aasa();
  if (!body) return new Response("Not found", { status: 404 });
  return new Response(JSON.stringify(body), { headers: { "content-type": "application/json", "cache-control": "public, max-age=3600" } });
}
