import { NextResponse } from "next/server";
import { macAppLatest } from "@/lib/mac-app";

export const dynamic = "force-dynamic";

/**
 * The version file LifeFlow for Mac reads to update itself (ADR 0036): { version, url, sha256, size }. Public (no session; the app asks
 * before anyone is signed in) and the same for everyone. It comes from `MAC_APP_LATEST_JSON`, written by `npm run release` in desktop/;
 * with nothing set, or something that fails the checks in `macAppLatest`, it says 404 and the app simply sees no update.
 */
export async function GET() {
  const latest = macAppLatest();
  if (!latest) return NextResponse.json({ error: "No version published" }, { status: 404 });
  return NextResponse.json(latest, { headers: { "cache-control": "public, max-age=0, s-maxage=300" } });
}
