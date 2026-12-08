import { eq } from "drizzle-orm";
import { getDb, closeDb } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { withUser } from "@/server/db/with-user";
import { createEvent } from "@/server/services/calendar";
import { createCourse } from "@/server/services/school";
import { createTask } from "@/server/services/tasks";
import { createEmployer, createShift } from "@/server/services/work";
import { todayIn } from "@/lib/dates";

const email = process.argv[2];
const TZ = "America/New_York";
const db = getDb();
const [u] = await db.select().from(users).where(eq(users.email, email));
await db
  .update(users)
  .set({ timezone: TZ, name: "Jordan Lee", preferences: { ...u.preferences, onboarding: "done", tour: "done", birthDate: "2000-01-15", aiConsentAt: "2026-01-01T00:00:00.000Z" } })
  .where(eq(users.id, u.id));
const today = todayIn(TZ);
await withUser(u.id, async (s) => {
  const course = await createCourse(s, { name: "MATH-2413-001 Calculus I (Fall 2026)" });
  await createEvent(s, TZ, { title: "Lecture", date: today, startTime: "11:00", endTime: "11:50", kind: "class", courseId: course.id });
  await createEvent(s, TZ, { title: "Study group", date: today, startTime: "14:00", endTime: "15:00", kind: "personal" });
  const job = await createEmployer(s, { name: "Target" });
  await createShift(s, TZ, { employerId: job.id, date: today, startTime: "17:00", endTime: "21:00" });
  await createTask(s, TZ, { title: "Email Prof. Lee", dueDate: today });
});
console.log("seeded", today);
await closeDb();
