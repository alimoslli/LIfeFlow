import { NextResponse } from "next/server";
import { getSessionUser } from "@/server/auth/current-user";
import { nativeAccountId } from "@/server/services/native-account";
import { errorResponse } from "@/server/http";

export const dynamic = "force-dynamic";

/**
 * Who this web view is signed in as, for the iPhone app only: a short hash of the user id, or null when nobody is (signed out, an ended
 * session, the waitlist, a suspended or under-13 account). The app compares it with the account it holds Apple Health, widget and
 * notification state for, and forgets that state on a mismatch or none. Never the id, email or name.
 */
export async function GET() {
  try {
    const user = await getSessionUser();
    return NextResponse.json({ account: user ? nativeAccountId(user.id) : null }, { headers: { "cache-control": "no-store" } });
  } catch (e) {
    return errorResponse(e);
  }
}
