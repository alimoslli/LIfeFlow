import { and, eq, ne } from "drizzle-orm";
import type { Database } from "@/server/db/client";
import { sessions } from "@/server/db/schema";
import { revokeRememberedDevices } from "@/server/auth/remembered-devices";
import { removeAllNativeDevices } from "@/server/services/native-push";
import { hashSessionToken } from "@/server/auth/sessions";

/**
 * Ends every session but this one (a password change, "Sign out of all other sessions"). Remembered phones go too, and so does what the
 * iPhone app holds for the account: every phone's notification registration and the app's own Apple Health key, like a password reset
 * or suspension. A phone's registration isn't tied to a session, so this phone's goes as well: the action says `phonesReset`, and this
 * phone forgets its Health key and sends its notification token again at once (`restartAfterPhonesReset`, lib/native-bind.ts). Keys the person made by hand are not touched.
 */
export async function signOutOtherSessions(db: Database, userId: string, currentToken: string) {
  await db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, hashSessionToken(currentToken))));
  await revokeRememberedDevices(db, userId);
  await removeAllNativeDevices(db, userId);
}
