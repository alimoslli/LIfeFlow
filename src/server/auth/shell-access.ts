import "server-only";
import { headers } from "next/headers";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { getDb } from "../db/client";
import { users } from "../db/schema";
import { letInThroughApp } from "../services/waitlist";
import { isShellAgent } from "@/lib/shell-route";

/** Whether this request comes from the iPhone app (its user agent; see `letInThroughApp` for why that is only a convenience). */
export const inShell = async (): Promise<boolean> => {
  try {
    return isShellAgent((await headers()).get("user-agent"));
  } catch {
    return false; // outside a request (a cron, a script): never the app
  }
};

/** True when this person is in now (let in just now, or already). Once per request per person. */
export const admitFromShell = cache(async (userId: string): Promise<boolean> => {
  const db = getDb();
  await letInThroughApp(db, userId);
  const [r] = await db.select({ access: users.access }).from(users).where(eq(users.id, userId));
  return r?.access === "in";
});
