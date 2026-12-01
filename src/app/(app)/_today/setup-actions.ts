"use server";
import { mutate, type ActionState } from "@/server/actions";
import { withCurrentUser } from "@/server/auth/current-user";
import { noteFirstRun } from "@/server/services/first-run-timing";
import { keptSchema } from "@/server/services/schedule-photo";
import { setUpSchedule } from "@/server/services/schedule-setup";
import { ServiceError } from "@/server/services/errors";
import { finishSetup } from "@/server/services/setup-first";
import { answerSetupAsk } from "@/server/services/setup-questions";

/**
 * Setup in the app. The picture was read into a proposal (api/setup/schedule); this saves only what the person kept, through
 * the same service the chat uses (`setUpSchedule`, which never adds a class or job twice). The message says only what was
 * really saved.
 */
export async function saveSchedulePhotoAction(kept: unknown): Promise<ActionState> {
  return mutate("onboarding.schedule_photo", async (s, u) => {
    const d = keptSchema.parse(kept);
    if (!d.classes.length && !d.jobs.length) throw new ServiceError("Tick at least one thing to add.");
    const r = await setUpSchedule(s, u.timezone || "UTC", { classes: d.classes, jobs: d.jobs });
    const classes = r.classes.filter((c) => !c.alreadyOnCalendar).length;
    const shifts = r.jobs.reduce((n, j) => n + j.shiftsAdded, 0);
    const jobs = r.jobs.filter((j) => j.newJob).length;
    if (!classes && !shifts && !jobs) throw new ServiceError("Those are already on your sky.");
    const parts = [classes && `${classes} class${classes === 1 ? "" : "es"}`, shifts && `${shifts} shift${shifts === 1 ? "" : "s"}`].filter(Boolean);
    return parts.length ? `Added ${parts.join(" and ")}.` : "Added your job.";
  });
}

/**
 * "Go to my sky": setup is done. The birthday is still required (`finishOnboarding`), and so is one real connection, read from
 * the account's own rows (`requireFirstConnection`), never from anything the browser says. Skip is gone.
 */
export async function finishSetupAction(): Promise<ActionState> {
  return mutate("onboarding.completed", async (s, u) => {
    await finishSetup(s, u.timezone || "UTC");
  });
}

/**
 * One answer to a first-minute question ("What's your story?", "What usually goes wrong in your week?", what they are working
 * toward). Saved as the person's own memory; never required, and setup finishes without any of them.
 */
export async function answerSetupQuestionAction(key: string, answer: string): Promise<ActionState> {
  return mutate("onboarding.question", async (s) => {
    await answerSetupAsk(s, { key, answer });
  });
}

/**
 * First-run timing (spec B7): the client says which step setup is on, or that the proof line was shown. Numbers only, written
 * with no page refresh (so it never redraws Today), and never able to fail setup.
 */
export async function noteFirstRunAction(mark: string): Promise<void> {
  if (typeof mark !== "string" || mark.length > 20) return;
  await withCurrentUser((s) => noteFirstRun(s, mark)).catch(() => {});
}
