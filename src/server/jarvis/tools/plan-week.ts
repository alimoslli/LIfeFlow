import { z } from "zod";
import { bookWeekPlan, plannerOnFor, planWeek } from "../../services/planner/week";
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

export const planWeekTools = [
  defineTool({
    name: "plan_my_week",
    description:
      "Lay out work sessions for the next 7 days around the user's real classes, shifts and events, before each deadline (our planner decides; never change its times). Returns blocks, anything that doesn't fit (short) and the one change that would make it fit (gives). Show the plan in a few short lines by day, say what doesn't fit and what would have to give, then offer to book it with book_week_plan. Estimates are starting guesses by kind of work; say so if asked. Books nothing.",
    schema: z.object({}),
    mutates: false,
    async execute(_a, ctx) {
      const plan = await ctx.run(async (s) => ((await plannerOnFor(s)) ? planWeek(s, ctx.tz, ctx.now) : null));
      if (!plan) return OFF;
      if (!plan.blocks.length && !plan.short.length)
        return { ...plan, nothingToPlan: true, note: "Nothing due in the next 7 days needs time planned. Say so in one line." };
      return plan;
    },
  }),
  defineTool({
    name: "book_week_plan",
    description:
      "Book the sessions from plan_my_week as study events, exactly as the plan gave them (workId, date, start, end). The user confirms first; each is checked again and anything no longer free comes back in skipped. Undo is offered after.",
    schema: z.object({ blocks: z.array(blockArg).min(1).max(30) }),
    mutates: true,
    confirm: (a) => `Book ${a.blocks.length} work session${a.blocks.length === 1 ? "" : "s"} on your calendar this week?`,
    async execute(a, ctx) {
      return ctx.run(async (s) => ((await plannerOnFor(s)) ? bookWeekPlan(s, ctx.tz, ctx.now, a.blocks) : OFF));
    },
  }),
];
