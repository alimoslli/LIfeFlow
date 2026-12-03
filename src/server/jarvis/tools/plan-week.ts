import { z } from "zod";
import { formatDateStr } from "@/lib/dates";
import { bookWeekPlan, plannerOn, planWeek, sessionLines, type WeekPlan } from "../../services/planner/week";
import { dateArg, defineTool, timeArg } from "../tool";

/**
 * Plan my week (owner's yes, 2026-12-03; ADR 0038): our planner decides, the skyling words it. Reading the plan books
 * nothing; booking always asks for the person's Confirm first and comes back with Undo. Nothing about money.
 */
const OFF = { unavailable: "Planning the whole week isn't available yet." };

const blockArg = z.object({
  workId: z.string().uuid().describe("workId from plan_my_week"),
  date: dateArg(),
  start: timeArg(),
  end: timeArg(),
});

type Booked = { created?: { start: string }[]; skipped?: unknown[] } | null;
const at = (start: string) => {
  const [date, time] = start.split(" ");
  const [h, m] = time.split(":").map(Number);
  return `${formatDateStr(date, "EEEE")} ${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
};

/** "Booked 3 study sessions this week. Monday 4 PM is first." from what was really saved, and what no longer fit. */
export function bookedLine(data: Booked) {
  const made = [...(data?.created ?? [])].sort((a, b) => a.start.localeCompare(b.start));
  const skipped = data?.skipped?.length ?? 0;
  const gone = skipped ? ` ${skipped} didn't fit any more.` : "";
  if (!made.length) return skipped ? `Nothing booked: those times aren't free any more.` : null;
  return `Booked ${made.length} study session${made.length === 1 ? "" : "s"} this week. ${at(made[0].start)} is first.${gone}`;
}

const planned = new WeakMap<object, Promise<WeekPlan>>();

export const planWeekTools = [
  defineTool({
    name: "plan_my_week",
    description:
      "Lay out work sessions for the next 7 days around the user's real classes, shifts and events, before each deadline (our planner decides; never change its times). Returns blocks, anything that doesn't fit (short) and the one change that would make it fit (gives). Say one short line; if something is short, what doesn't fit and what would have to give; if leftOut has items, that those come next time. Don't list the sessions in words: call book_week_plan with the blocks in the same answer, and its card lists each session for the user to confirm (don't ask in words). Estimates are starting guesses by kind of work; say so if asked. Books nothing.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      if (!plannerOn()) return OFF;
      // one plan per turn (QA, 2026-12-03): asked again in the same turn, the same plan comes back without solving again
      let pending = planned.get(ctx);
      if (!pending) planned.set(ctx, (pending = ctx.run((s) => planWeek(s, ctx.tz, ctx.now))));
      const plan = await pending;
      if (!plan.blocks.length && !plan.short.length)
        return { ...plan, nothingToPlan: true, note: "Nothing due in the next 7 days needs time planned. Say so in one line." };
      return plan;
    },
  }),
  defineTool({
    name: "book_week_plan",
    description:
      "Book the sessions from plan_my_week as study events, exactly as the plan gave them (workId, date, start, end). Call it right after showing the plan; the user taps Book it or Not now first; each is checked again and anything no longer free comes back in skipped. Undo is offered after.",
    schema: z.object({ blocks: z.array(blockArg).min(1).max(30) }),
    mutates: true,
    // the card lists every session, from their own records, so they approve exactly what gets booked (QA, 2026-12-03)
    confirm: async (a, ctx) => {
      const lines = await ctx.run((s) => sessionLines(s, a.blocks));
      return [`Book ${lines.length === 1 ? "this study session" : `these ${lines.length} study sessions`}?`, ...lines].join("\n");
    },
    async execute(a, ctx) {
      if (!plannerOn()) return OFF;
      return ctx.run((s) => bookWeekPlan(s, ctx.tz, ctx.now, a.blocks));
    },
    // what "Book it" says after (owner's picture, 2026-12-03): "Booked 3 study sessions this week." and the first one
    done: (data) => bookedLine(data as Booked),
  }),
];
