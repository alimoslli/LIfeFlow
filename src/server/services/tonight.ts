import { addDaysStr, clockIn, durationWords, formatIn, localDateOf, localToInstant, timeRangeIn, todayIn } from "@/lib/dates";
import { series } from "../db/series";
import type { UserScope } from "../db/with-user";
import { getAgenda } from "./calendar";
import { listAccounts } from "./finance/accounts";
import { balancesOf } from "./finance/overview";
import { upcomingRecurring } from "./finance/planning";
import { listAssignments } from "./school";
import { listTasks } from "./tasks";
import { courseLabel } from "@/lib/course-label";

/**
 * "Tonight": the next 24 hours of a life on one small page, from the person's own records and nothing else (the north star, ADR 0033).
 * No AI and no guesses: what is due, what the shift or events take, how many free hours are left, and (unless Money is locked) what is left
 * after the bills due this week. With a plan ("go out: $25, 3 hours") it shows what that plan costs in the same units.
 * Assumes you're up until `AWAKE_UNTIL`, and says so.
 */
export const AWAKE_UNTIL = "23:00";
const HOUR = 3_600_000;
/** Things that happen in a room on a day (a presentation, a class session) rather than work to sit down and do. */
const happensInRoom = (title: string) => /\b(presentations?|presenting|pitch(es)?|demo day|attendance|in[- ]class|class (day|session)|lecture)\b/i.test(title);
const PLANNED_KINDS = new Set(["study", "personal", "reminder", "other"]);

export type TonightPlan = { label?: string; spendCents?: number; hours?: number };

export async function tonight(scope: UserScope, tz: string, now: Date, opts: { includeMoney: boolean; plan?: TonightPlan }) {
  const today = todayIn(tz, now);
  const horizon = new Date(now.getTime() + 24 * HOUR);
  const awakeEnd = localToInstant(today, AWAKE_UNTIL, tz);
  const weekEnd = addDaysStr(today, 6);

  const [agenda, upcoming, overdue, tasks] = await series(
    () => getAgenda(scope, tz, today, addDaysStr(today, 1), { include: ["event", "shift"], now }),
    () => listAssignments(scope, tz, { view: "upcoming", now, limit: 100 }),
    () => listAssignments(scope, tz, { view: "overdue", now, limit: 50 }),
    () => listTasks(scope, { status: "open", dueBefore: horizon }),
  );
  const money = opts.includeMoney
    ? await series(
        () => upcomingRecurring(scope, today, weekEnd),
        () => listAccounts(scope),
      )
    : null;

  const fromNow = (d: Date) => (d <= now ? "already past" : `${durationWords(Math.round((d.getTime() - now.getTime()) / 60_000))} from now`);
  const when = (d: Date) => `${localDateOf(d, tz) === today ? "today" : "tomorrow"} ${formatIn(d, tz, "h:mm a")}`;
  const check = (title: string) =>
    happensInRoom(title) ? " (a presentation or class-day entry, not necessarily homework: ask if anything is left before suggesting it)" : "";
  const dueUnsorted = [
    ...overdue.map((a) => ({
      what: a.title,
      course: courseLabel(a.course) ?? "",
      kind: a.kind as string,
      due: "overdue",
      at: 0,
      late: true,
      needsCheck: happensInRoom(a.title),
      say: `${a.title} is overdue${check(a.title)}`,
    })),
    ...upcoming
      .filter((a) => a.dueAt && a.dueAt <= horizon)
      .map((a) => ({
        what: a.title,
        course: courseLabel(a.course) ?? "",
        kind: a.kind as string,
        due: when(a.dueAt!),
        at: a.dueAt!.getTime(),
        late: false,
        needsCheck: happensInRoom(a.title),
        say: `${a.title} due ${when(a.dueAt!)}, ${fromNow(a.dueAt!)}${check(a.title)}`,
      })),
    ...tasks
      .filter((t) => t.dueAt)
      .map((t) => ({
        what: t.title,
        course: null as string | null,
        kind: "to-do",
        due: t.dueAllDay ? "today" : when(t.dueAt!),
        late: t.dueAt! < now,
        at: t.dueAt!.getTime(),
        needsCheck: false,
        say: t.dueAllDay ? `${t.title} due today` : `${t.title} due ${when(t.dueAt!)}, ${fromNow(t.dueAt!)}`,
      })),
  ];

  const due = [...dueUnsorted].sort((a, b) => a.at - b.at);
  // The one best move, decided here and not by the model: real open work first (due soonest comes first in `due`), a presentation or
  // class-day entry only as a question, and rest when nothing is due. Done work never gets here (the lists hold open items only).
  const work = due.filter((d) => !d.needsCheck);
  const unsure = due.filter((d) => d.needsCheck);
  const bestMove = work[0]
    ? `Best move: ${work[0].say}.`
    : unsure[0]
      ? `Nothing that is clearly homework is due. Ask in one short line whether anything is left for ${unsure[0].what}; don't tell them to do it.`
      : "Nothing is due that needs work tonight. Rest or a small head start is fine.";

  // Time already spoken for between now and bedtime: shifts, classes and events, clipped to that window.
  const blocks = agenda
    .filter((i) => i.blocksTime && i.endsAt && i.endsAt > now && i.startsAt < awakeEnd)
    .map((i) => ({
      title: i.title.replace(/^Work · /, "Work at "),
      kind: i.kind as string,
      startsAt: i.startsAt,
      from: formatIn(i.startsAt, tz, "h:mm a"),
      to: formatIn(i.endsAt!, tz, "h:mm a"),
      /** A study block, or anything the person put there for themselves, is a plan; classes, shifts, exams and appointments are fixed. */
      planned: PLANNED_KINDS.has(i.kind as string),
      range: timeRangeIn(i.startsAt, i.endsAt!, tz),
      minutes: Math.round((Math.min(i.endsAt!.getTime(), awakeEnd.getTime()) - Math.max(i.startsAt.getTime(), now.getTime())) / 60_000),
    }))
    .filter((b) => b.minutes > 0)
    .map((b) => ({
      ...b,
      say: b.planned
        ? `planned: ${b.title} ${b.range}${b.startsAt <= now ? " (on your calendar, not proof you're doing it)" : ""}`
        : `fixed: ${b.title} ${b.range}`,
    }));
  const windowMin = Math.max(0, Math.round((awakeEnd.getTime() - now.getTime()) / 60_000));
  const busyMin = blocks.reduce((n, b) => n + b.minutes, 0);
  const freeMin = Math.max(0, windowMin - busyMin);
  // Plans are not facts: what is free if only the fixed things (classes, shifts, exams, appointments) are in the way.
  const fixedMin = blocks.filter((b) => !b.planned).reduce((n, b) => n + b.minutes, 0);
  const freeFixedMin = Math.max(0, windowMin - fixedMin);
  const bed = clockIn(awakeEnd, tz);
  const planned = blocks.filter((b) => b.planned);
  const sayWindow =
    windowMin === 0
      ? `It's already past ${bed}.`
      : `${durationWords(windowMin)} until ${bed}` +
        (fixedMin ? `, ${durationWords(freeFixedMin)} of it not taken by fixed things` : ", nothing fixed in the way") +
        (planned.length
          ? `; ${planned.map((b) => `${b.title} ${b.range}`).join(" and ")} ${planned.length === 1 ? "is" : "are"} only a plan on the calendar`
          : "") +
        ".";

  let cash: {
    cashCents: number;
    billsThisWeekCents: number;
    leftAfterBillsCents: number;
    bills: { name: string; date: string; amountCents: number }[];
  } | null = null;
  if (money) {
    const bills = money[0].filter((b) => b.amountCents < 0).map((b) => ({ name: b.name, date: b.date, amountCents: -b.amountCents }));
    const cashCents = balancesOf(money[1]).cashCents;
    const billsThisWeekCents = bills.reduce((n, b) => n + b.amountCents, 0);
    cash = { cashCents, billsThisWeekCents, leftAfterBillsCents: cashCents - billsThisWeekCents, bills };
  }

  const plan = opts.plan;
  const tradeoff = plan
    ? {
        label: plan.label ?? "this plan",
        freeAfter: plan.hours != null ? durationWords(Math.max(0, freeMin - Math.round(plan.hours * 60))) : null,
        freeMinutesAfter: plan.hours != null ? Math.max(0, freeMin - Math.round(plan.hours * 60)) : null,
        overFreeTime: plan.hours != null ? Math.round(plan.hours * 60) > freeMin : null,
        leftAfterBillsAfterCents: cash && plan.spendCents != null ? cash.leftAfterBillsCents - plan.spendCents : null,
        wouldDipBelowZero: cash && plan.spendCents != null ? cash.leftAfterBillsCents - plan.spendCents < 0 : null,
        itemsStillDue: due.length,
      }
    : null;

  return {
    asOf: formatIn(now, tz, "EEE h:mm a"),
    due,
    blocks,
    freeMinutes: freeMin,
    freeMinutesFixedOnly: freeFixedMin,
    /** Ready-made exact phrases: quote these, never work out times or durations yourself. */
    say: { window: sayWindow, bedtime: bed, bestMove },
    cash,
    tradeoff,
    assumes: `You're up until ${AWAKE_UNTIL}. Free time is what's left of that after shifts, classes and events.${opts.includeMoney ? "" : " Money is locked, so it's left out."}${cash ? " Money is cash minus bills due in the next 7 days." : ""}`,
  };
}
