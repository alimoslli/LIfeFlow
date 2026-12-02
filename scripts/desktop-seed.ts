/**
 * Test fixture for LifeFlow for Mac's tests (desktop/tests): one finished account with a little of today on its sky, in the
 * e2e database only. Never run against production.
 *   E2E_DATABASE_URL=... npx tsx scripts/desktop-seed.ts   → prints {"email","password","userId"}
 */
import "dotenv/config";
process.env.DATABASE_URL = process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL;
import { sql } from "drizzle-orm";
import { addDaysStr, localToInstant, todayIn } from "../src/lib/dates";
import { closeDb, getDb } from "../src/server/db/client";
import { users } from "../src/server/db/schema";
import { eq } from "drizzle-orm";
import { withUser } from "../src/server/db/with-user";
import { registerUser } from "../src/server/services/accounts";
import { createEvent } from "../src/server/services/calendar";
import { createTask } from "../src/server/services/tasks";

const TZ = process.env.DESKTOP_TZ ?? "America/New_York";
const hhmm = (d: Date) => new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(d);

async function main() {
  const db = getDb();
  const email = process.env.DESKTOP_EMAIL ?? `desktop-${Date.now()}@example.com`;
  const password = "correct horse battery";
  const user = await registerUser(db, { name: "Jordan Lee", email, password, timezone: TZ });
  await db
    .update(users)
    .set({
      preferences: sql`${users.preferences} || ${JSON.stringify({ birthDate: "2000-01-15", onboarding: "done", tour: "done", companion: process.env.DESKTOP_COMPANION ?? "ray", aiConsentAt: "2026-01-01T00:00:00.000Z" })}::jsonb`,
    })
    .where(eq(users.id, user.id));
  const now = new Date();
  const today = todayIn(TZ, now);
  const at = (mins: number) => hhmm(new Date(now.getTime() + mins * 60_000));
  void localToInstant;
  // DESKTOP_ITEMS=0|1|3|12 (the box's pictures and layout test): that many things today, at fixed hours, whatever the time of day
  const many = process.env.DESKTOP_ITEMS;
  if (many != null && many !== "") {
    const n = Number(many);
    const NAMES = [
      "Final Case Presentation",
      "Stats",
      "Lab report",
      "Email advisor",
      "Calculus",
      "Shift at Target",
      "Study group",
      "Read chapter 7",
      "Gym",
      "Call mom",
      "Pay rent",
      "Dinner with Sam",
    ];
    await withUser(user.id, async (s) => {
      for (let i = 0; i < n; i++) {
        const hh = String(Math.min(7 + Math.floor((i * 16) / Math.max(n, 1)), 22)).padStart(2, "0");
        const title = NAMES[i % NAMES.length];
        if (i % 3 === 2) await createTask(s, TZ, { title, priority: "medium", dueDate: today, dueTime: `${hh}:30` });
        else await createEvent(s, TZ, { title, kind: i % 3 === 0 ? "class" : "personal", date: today, startTime: `${hh}:00`, endTime: `${hh}:50` });
      }
    });
    console.log(JSON.stringify({ email, password, userId: user.id }));
    await closeDb();
    return;
  }
  await withUser(user.id, async (s) => {
    // times are relative to now, so the sky always has something next
    await createEvent(s, TZ, { title: "Stats", kind: "class", date: today, startTime: at(90), endTime: at(150), location: "Hall B" });
    await createEvent(s, TZ, { title: "Study group", kind: "personal", date: addDaysStr(today, 1), startTime: "10:00", endTime: "11:00" });
    await createTask(s, TZ, { title: "Lab report", priority: "high", dueDate: today, dueTime: "23:59" });
    await createTask(s, TZ, { title: "Email advisor", priority: "medium", dueDate: today });
  });
  console.log(JSON.stringify({ email, password, userId: user.id }));
  await closeDb();
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
});
