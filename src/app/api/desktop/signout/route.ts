import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/server/db/client";
import { deleteSession, SESSION_COOKIE } from "@/server/auth/sessions";
import { errorResponse } from "@/server/http";

export const dynamic = "force-dynamic";

/** The Mac app's Sign out: ends its own session at the server (the cookie it holds). */
export async function POST() {
  try {
    const token = (await cookies()).get(SESSION_COOKIE)?.value;
    if (token) await deleteSession(getDb(), token);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
