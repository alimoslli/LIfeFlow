/**
 * How Jarvis words what he says on his own. Detectors produce facts (real
 * numbers); this turns them into a message in the user's chosen tone. Pure,
 * so the personality settings can preview it live.
 */

import { formatDateStr } from "./dates";
import { bareCode, examLabel } from "./course-label";

export type JarvisTone = "coach" | "friend" | "direct";
export type Mood = "win" | "warn" | "info";
export type Parts = { headline: string; fact: string; ask?: string; mood: Mood };

/** Money as Jarvis says it: cents under $100 when there are any, whole dollars above. */
export const usd = (cents: number) => {
  const d = Math.abs(cents) / 100;
  return `$${d >= 100 ? Math.round(d).toLocaleString("en-US") : d.toFixed(d % 1 ? 2 : 0)}`;
};
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;
type F = Record<string, unknown>;
const s = (f: F, k: string) => String(f[k] ?? "");
// an exam by its class, or by its own title while the class has only a number (owner, 2026-11-12; older cards carry the number)
const examWhat = (f: F) => (f.what ? s(f, "what") : examLabel(bareCode(s(f, "course")) ? null : s(f, "course"), s(f, "kind"), s(f, "exam") || s(f, "kind")));
const n = (f: F, k: string) => Number(f[k] ?? 0);

/** "22:00" as "10 PM", "23:30" as "11:30 PM". */
const clock = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "AM" : "PM"}`;
};

/** One entry per message kind. Facts come from the detectors in services/proactive. */
const KINDS: Record<string, (f: F) => Parts> = {
  email_brief: (f) => ({
    headline: `${n(f, "count")} important email${n(f, "count") === 1 ? "" : "s"} this morning`,
    fact: s(f, "emails"),
    ask: "Want me to open one or tell you what needs a reply?",
    mood: "info",
  }),
  spending_pace: (f) => ({
    headline: `${s(f, "category")} is running high`,
    fact: `You spent ${usd(n(f, "spentCents"))} on ${s(f, "category").toLowerCase()} this week, ${usd(n(f, "overCents"))} more than usual.`,
    ask: f.fromCategory ? `Want me to move ${usd(n(f, "moveCents"))} from ${s(f, "fromCategory")} to ${s(f, "category")}?` : "Want to see where it went?",
    mood: "warn",
  }),
  // a monthly limit before it's passed, and when it is (owner's yes, 2026-12-04): the amount left and the days left, never guilt
  budget_pace: (f) => ({
    headline: `${s(f, "category")} is on pace to pass ${usd(n(f, "limitCents"))}`,
    fact: `${usd(n(f, "leftCents"))} left of your ${usd(n(f, "limitCents"))} ${s(f, "category").toLowerCase()} limit, with ${plural(n(f, "daysLeft"), "day")} to go.`,
    ask: f.fromCategory ? `Want me to move ${usd(n(f, "moveCents"))} from ${s(f, "fromCategory")} this month?` : "Want a plan to keep it under?",
    mood: "warn",
  }),
  budget_over: (f) => ({
    headline: `${s(f, "category")} passed its ${usd(n(f, "limitCents"))} limit`,
    fact: `${usd(n(f, "spentCents"))} so far this month, ${usd(n(f, "overCents"))} over, with ${plural(n(f, "daysLeft"), "day")} to go.`,
    ask: f.fromCategory
      ? `Want me to move ${usd(n(f, "moveCents"))} from ${s(f, "fromCategory")} to cover it this month?`
      : "Want a plan for the rest of the month?",
    mood: "warn",
  }),
  goal_milestone: (f) => ({
    headline: `${n(f, "percent")}% of the way to ${s(f, "goal")}`,
    fact:
      `You're ${n(f, "percent")}% of the way to ${s(f, "goal")}` +
      (n(f, "weeksAhead") > 0
        ? `, ${plural(n(f, "weeksAhead"), "week")} ahead of plan.`
        : n(f, "weeksAhead") < 0
          ? `, ${plural(-n(f, "weeksAhead"), "week")} behind plan.`
          : "."),
    ask: n(f, "weeksAhead") < 0 && n(f, "extraCents") ? `Adding ${usd(n(f, "extraCents"))} a week gets you back on track.` : undefined,
    mood: "win",
  }),
  // owner, 2026-11-12: study time offered before an exam, one tap to book it
  exam_study: (f) => ({
    headline: `${examWhat(f)} ${s(f, "examDay")}`,
    fact: f.noFreeBlock
      ? `Your ${examWhat(f)} is ${s(f, "examDay")}, and your days before it are full.`
      : `Your ${examWhat(f)} is ${s(f, "examDay")}, and nothing is booked to study for it yet.`,
    ask: f.noFreeBlock
      ? "Want to look at your week together and find some time?"
      : f.done
        ? `I blocked ${n(f, "minutes")} minutes ${s(f, "blockWhen")}.`
        : `${s(f, "blockWhen")} is free. Want me to block ${n(f, "minutes")} minutes?`,
    mood: f.noFreeBlock ? "warn" : "info",
  }),
  // owner, 2026-11-12: gentle, only when it helps, never naming the habit; it says what the earlier start buys
  start_earlier: (f) => ({
    headline: `A head start on ${s(f, "assignment")}`,
    fact: `${s(f, "assignment")} is due ${s(f, "dueDay")}. Starting ${s(f, "blockWhen")} leaves you ${plural(n(f, "roomDays"), "day")} of room.`,
    ask: f.done ? `I blocked 90 minutes ${s(f, "blockWhen")}.` : "Want me to block 90 minutes then?",
    mood: "info",
  }),
  // first run, frame 7 (owner, 2026-12-01): they said a weekday piles up, and tomorrow is that day and really is full
  pile_up: (f) => {
    const names = Array.isArray(f.names) ? (f.names as unknown[]).map(String) : [];
    const list = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : (names[0] ?? "a full day");
    const more = n(f, "count") > names.length ? `, and more` : "";
    const what = n(f, "moveCount") === 1 ? s(f, "moveTitle") : `${n(f, "moveCount")} to-dos`;
    return {
      headline: `${s(f, "day")} is a full one`,
      fact: `You said ${s(f, "day")}s pile up. Tomorrow has ${list}${more}.`,
      ask:
        f.fix === "move"
          ? f.done
            ? `I moved ${what} to today.`
            : `Want me to move ${what} to today?`
          : f.done
            ? `I blocked an hour ${s(f, "blockWhen")}.`
            : `Want me to block an hour ${s(f, "blockWhen")} to get ahead?`,
      mood: "info",
    };
  },
  // gamechanger 1 (owner, 2026-11-26): the skyling offers to do the hunting; the writing stays theirs
  // gamechanger 2 (owner, 2026-11-26): the night before, only what they missed
  exam_eve: (f) => ({
    headline: `${s(f, "what")} tomorrow`,
    fact: `${plural(n(f, "missedCount"), "practice question")} from your last round ${n(f, "missedCount") === 1 ? "needs" : "need"} another go.`,
    ask: "Want a quick round on just those?",
    mood: "info",
  }),
  // gamechanger 7 (owner, 2026-11-26): learned from their own clock-outs, never a guess
  sunday_learned: (f) => ({
    headline: `Keep ${s(f, "day")} night free?`,
    fact: `Your ${s(f, "day")} shifts at ${s(f, "workplace")} ran about ${n(f, "typicalMin")} minutes long ${n(f, "long")} of the last ${n(f, "worked")} times. Next ${s(f, "day")}'s ends at ${s(f, "endsAt")}.`,
    ask: f.done ? "I kept the hour after it free." : "Want me to keep the hour after it free?",
    mood: "info",
  }),
  paper_pack: (f) => ({
    headline: `Sources for ${s(f, "assignment")}`,
    fact: `${s(f, "assignment")} is due ${s(f, "dueDay")}. I can find sources and questions to start from.`,
    ask: "Want me to gather them?",
    mood: "info",
  }),
  deadline_conflict: (f) => ({
    headline: `${s(f, "assignment")} vs. your shift`,
    fact: `${s(f, "assignment")} is due ${s(f, "dueDay")} and you work ${s(f, "shiftWhen")}.`,
    ask: f.noFreeBlock
      ? "There's no free 2-hour stretch before then. Want a ready text to ask someone to swap the shift?"
      : f.done
        ? `I blocked ${s(f, "blockWhen")} for it.`
        : `Want me to block ${s(f, "blockWhen")}?`,
    mood: "warn",
  }),
  bill_short: (f) => ({
    headline: `${s(f, "bill")} may not be covered`,
    fact: `${s(f, "bill")} (${usd(n(f, "billCents"))}) is due ${s(f, "dueIn")} and your checking is ${usd(n(f, "shortCents"))} short.`,
    ask: s(f, "options") || "Want two ways to cover it?",
    mood: "warn",
  }),
  bill_due: (f) => ({
    headline: `${s(f, "bill")} is due ${s(f, "dueIn")}`,
    fact: `${s(f, "bill")} (${usd(n(f, "billCents"))}) is due ${s(f, "dueIn")}. You have ${usd(n(f, "cashCents"))} in checking.`,
    ask: "Want a reminder the day it's due?",
    mood: "info",
  }),
  payday_split: (f) => ({
    headline: `Payday ${s(f, "when")}`,
    fact: `Payday ${s(f, "when")} (${usd(n(f, "payCents"))} expected). Here's how I'd split it: ${s(f, "split")}.`,
    ask: "Want a reminder on payday to set it aside?",
    mood: "info",
  }),
  task_streak: (f) => ({
    headline: `${n(f, "days")}-day streak`,
    fact: `You've finished every to-do ${n(f, "days")} days in a row.${f.best ? " Best streak yet." : ""}`,
    mood: "win",
  }),
  promise_check: (f) => ({
    headline: `Your promise: ${s(f, "text")}`,
    fact: `You told me you would: "${s(f, "text")}".`,
    ask: "Did you do it?",
    mood: "info",
  }),
  overdue_check: (f) => {
    const items = Array.isArray(f.items) ? (f.items as { origin?: string; title?: string; course?: string | null }[]) : [];
    if (items.length === 1) {
      const it = items[0];
      const title = String(it.title ?? "it");
      return {
        headline: it.origin === "assignment" ? `Did you hand in ${title}${it.course ? ` for ${it.course}` : ""}?` : `Did you get to ${title}?`,
        fact: "It was due a couple of days ago and I haven't seen it ticked. I've taken it off your sky until you tell me.",
        mood: "info",
      };
    }
    return {
      headline: `${items.length} things from a few days ago: did they happen?`,
      fact: `${items
        .slice(0, 4)
        .map((i) => String(i.title ?? ""))
        .join(", ")}${items.length > 4 ? " and more" : ""}. I've taken them off your sky until you tell me.`,
      mood: "info",
    };
  },
  submission_seen: (f) => ({
    headline: `Looks like you handed in ${s(f, "title")}`,
    fact: `An email from ${s(f, "from")} says it was received${f.course ? ` for ${s(f, "course")}` : ""}.`,
    ask: "Tick it?",
    mood: "win",
  }),
  promise_kept: (f) => ({
    headline: `Promise kept: ${s(f, "text")}`,
    fact: `You said you'd do it and your to-do shows it's done.${n(f, "keptWeek") >= 3 ? ` That's ${n(f, "keptWeek")} kept this week.` : ""}`,
    mood: "win",
  }),
  saved_more: (f) => ({
    headline: `You saved ${usd(n(f, "moreCents"))} more`,
    fact: `In ${s(f, "month")} you saved ${usd(n(f, "savedCents"))}, ${usd(n(f, "moreCents"))} more than the month before.`,
    ask: f.goal ? `Want to put ${usd(n(f, "moveCents"))} toward ${s(f, "goal")}?` : undefined,
    mood: "win",
  }),
  overdue_tasks: (f) => ({
    headline: `${plural(n(f, "count"), "to-do")} past due`,
    fact: `${s(f, "titles")} ${n(f, "count") === 1 ? "is" : "are"} past due.`,
    ask: f.done ? "I moved them to tomorrow." : "Move them to tomorrow?",
    mood: "info",
  }),
  unusual_spend: (f) =>
    f.firstTime
      ? {
          // a big charge somewhere new (no charge there in the last 4 months): named plainly, with the way out if it isn't theirs
          headline: `New charge: ${s(f, "merchant")}`,
          fact: `${usd(n(f, "amountCents"))} at ${s(f, "merchant")}, the first charge from them in 4 months.`,
          ask: "Was that you? If not, your bank can stop it.",
          mood: "warn",
        }
      : {
          headline: `Unusual charge: ${s(f, "merchant")}`,
          fact: `${usd(n(f, "amountCents"))} at ${s(f, "merchant")} is about ${n(f, "times")}x what you usually spend there.`,
          ask: "Was that expected?",
          mood: "warn",
        },
  subscription_overlap: (f) => ({
    headline: `${n(f, "count")} ${s(f, "job")} services at once`,
    fact: `You pay for ${s(f, "names")}, about ${usd(n(f, "yearlyCents"))} a year together.`,
    ask: "Keep them all, or pause the one you use least?",
    mood: "info",
  }),
  morning_brief: (f) => ({
    headline: "Your morning brief",
    fact: `${n(f, "count") ? `${plural(n(f, "count"), "thing")} on today's list` : "A clear day"}${f.money ? `, ${s(f, "money")}` : ""}.`,
    ask: f.oneThing ? `The one thing: ${s(f, "oneThing")}.` : undefined,
    mood: "info",
  }),
  evening_wrap: (f) => ({
    headline: "Today's wrap-up",
    // never "you finished 0" and never "didn't happen" (no guilt words): what got done, then what's still open
    fact: n(f, "done")
      ? `You finished ${plural(n(f, "done"), "to-do")} today.${n(f, "left") ? ` ${n(f, "left") === 1 ? "1 is" : `${n(f, "left")} are`} still open.` : ""}`
      : `${n(f, "left") === 1 ? "1 to-do is" : `${n(f, "left")} to-dos are`} still open.`,
    ask: n(f, "left") ? (n(f, "done") ? "Move the rest to tomorrow?" : n(f, "left") === 1 ? "Move it to tomorrow?" : "Move them to tomorrow?") : undefined,
    mood: n(f, "left") ? "info" : "win",
  }),
  weekly_review: (f) => ({
    headline: "Your week in review",
    // no spending line when it was kept off the lock screen (the Money lock, `pushText`)
    fact: `${plural(n(f, "done"), "to-do")} done, ${n(f, "slipped")} still open${f.spentCents === undefined ? "" : `, ${usd(n(f, "spentCents"))} spent${n(f, "budgetCents") ? ` of about ${usd(n(f, "budgetCents"))} budgeted` : ""}`}.${f.heaviest ? ` Next week, ${s(f, "heaviest")} is the heaviest day.` : ""}`,
    ask: f.change ? `One change for next week: ${s(f, "change")}` : undefined,
    mood: "info",
  }),
  monthly_review: (f) => ({
    headline: `${s(f, "month")} in review`,
    fact:
      f.rate === null || f.rate === undefined
        ? `You spent ${usd(n(f, "spentCents"))} in ${s(f, "month")}.`
        : `You kept ${n(f, "rate")}% of what came in during ${s(f, "month")}.`,
    ask: "Want the full breakdown?",
    mood: Number(f.rate) > 0 ? "win" : "info",
  }),
  goal_forecast: (f) => ({
    headline: `${s(f, "goal")} forecast`,
    fact: f.paceDate ? `At this pace you reach ${s(f, "goal")} in ${s(f, "paceDate")}.` : `${s(f, "goal")} has no regular savings yet.`,
    ask: `Adding ${usd(n(f, "extraCents"))} a week makes it ${s(f, "fasterDate")}.${f.weeklyStepCents ? ` To hit your date: ${usd(n(f, "weeklyStepCents"))} a week.` : ""}`,
    mood: "info",
  }),
  habit_streak: (f) => ({
    headline: `${s(f, "habit")}: ${n(f, "days")} in a row`,
    fact: `${n(f, "days")} in a row on "${s(f, "habit")}".${f.best ? " Best streak yet." : ""}`,
    mood: "win",
  }),
  habit_struggle: (f) => {
    // Messages saved before Nov 2026 only have `missed` (of the last 5).
    const of = n(f, "of") || 5;
    const kept = f.kept === undefined ? Math.max(0, of - n(f, "missed")) : n(f, "kept");
    const unit = s(f, "unit") || "times";
    return {
      headline: `${s(f, "habit")} is off track`,
      fact: `"${s(f, "habit")}": ${kept} of the last ${of} ${unit}. That's off track${f.thisWeek ? " this week" : ""}.`,
      ask: f.slotDate
        ? `${formatDateStr(s(f, "slotDate"), "EEEE")} ${clock(s(f, "slotTime"))} is open to get back on track.`
        : f.smaller
          ? `Try ${s(f, "smaller")} for two weeks to get back on track?`
          : "Want to make it smaller for a while to get back on track?",
      mood: "info",
    };
  },
  subscription_price_up: (f) => ({
    headline: `${s(f, "name")} went up`,
    fact: `${s(f, "name")} went from ${usd(n(f, "fromCents"))} to ${usd(n(f, "toCents"))}, ${usd(n(f, "yearlyExtraCents"))} more a year.`,
    ask: "Keep it, or want cancel steps?",
    mood: "warn",
  }),
  subscription_total: (f) => ({
    headline: `Your subscriptions: ${usd(n(f, "monthlyCents"))} a month`,
    fact: `${plural(n(f, "count"), "subscription")} come to ${usd(n(f, "monthlyCents"))} a month, ${usd(n(f, "yearlyCents"))} a year. The biggest is ${s(f, "top")}.`,
    ask: "Want to go through them?",
    mood: "info",
  }),
  trial_ending: (f) => ({
    headline: `${s(f, "name")} trial ends ${n(f, "daysLeft") === 0 ? "today" : `in ${plural(n(f, "daysLeft"), "day")}`}`,
    fact: `Your ${s(f, "name")} free trial turns into ${usd(n(f, "thenCents"))} ${n(f, "daysLeft") === 0 ? "today" : `in ${plural(n(f, "daysLeft"), "day")}`}.`,
    ask: "Keep it or cancel before then?",
    mood: "warn",
  }),
  new_subscription: (f) => ({
    headline: `New recurring charge: ${s(f, "name")}`,
    fact: `${s(f, "name")} charged you about ${usd(n(f, "amountCents"))} ${n(f, "count")} times, on a regular schedule.`,
    ask: "Want to track it with your subscriptions?",
    mood: "info",
  }),
  week_ahead: (f) => ({
    headline: `${s(f, "day")} is your big day this week`,
    fact: `${s(f, "day")} has about ${n(f, "hours")} hours on it: ${s(f, "why")}.${f.lighter ? ` ${s(f, "lighter")} ${n(f, "lighterHours") < 1 ? "is wide open" : `is lighter (about ${plural(n(f, "lighterHours"), "hour")})`}.` : ""}`,
    ask: f.lighter ? `Want me to move what I can to ${s(f, "lighter")}?` : "Want to look at the week together?",
    mood: "info",
  }),
  review_transactions: (f) => ({
    headline: `${plural(n(f, "count"), "transaction")} need${n(f, "count") === 1 ? "s" : ""} a category`,
    fact: `I'm not sure where ${n(f, "count") === 1 ? "one recent transaction goes" : `${n(f, "count")} recent transactions go`}, like ${s(f, "example")}. I'll show you my best guesses.`,
    ask: "Want to go through them together? It takes a minute.",
    mood: "info",
  }),
  double_charge: (f) => ({
    headline: `Possible double charge: ${s(f, "merchant")}`,
    fact: `${s(f, "merchant")} charged you ${usd(n(f, "amountCents"))} twice, on ${s(f, "first")} and ${s(f, "second")}.`,
    ask: "If you only bought it once, the merchant or your bank can refund one. Want me to add a to-do to check?",
    mood: "warn",
  }),
  bank_fees: (f) => ({
    headline: `${usd(n(f, "totalCents"))} in bank fees this month`,
    fact: `Your bank charged ${plural(n(f, "count"), "fee")} in the last 30 days, including ${s(f, "example")}.`,
    ask: "Banks often refund a first overdraft fee if you call and ask. Want a short script?",
    mood: "warn",
  }),
  savings_found: (f) => ({
    headline: `Cheaper option for ${s(f, "bill")}`,
    fact: `Switching to ${s(f, "provider")} ${s(f, "plan")} saves about ${usd(n(f, "yearlyCents"))}/year (source: ${s(f, "source")}).`,
    ask: "Want the details and a script to ask your provider to match it?",
    mood: "info",
  }),
  weekly_learned: (f) => ({
    headline: "What I learned this week",
    fact:
      n(f, "count") > 0
        ? `I learned ${plural(n(f, "count"), "new thing")} about you this week${n(f, "up") + n(f, "down") ? `, and you rated ${n(f, "up")} answer${n(f, "up") === 1 ? "" : "s"} helpful` : ""}.`
        : `You rated ${n(f, "up")} answer${n(f, "up") === 1 ? "" : "s"} helpful and ${n(f, "down")} not helpful this week.`,
    ask: "Anything wrong or out of date? You can fix it in one tap.",
    mood: "info",
  }),
  question: (f) => ({
    headline: s(f, "question"),
    fact: "A quick one so I can help you better.",
    ask: "Your answer goes into What your skyling knows in Settings, where you can edit or delete it.",
    mood: "info",
  }),
  consent: () => ({
    headline: "Can I learn from your answers?",
    fact: "I'd like to notice which of my messages help and which you skip, so I speak up at better times and less about what you don't need.",
    ask: "You can change this anytime in Settings.",
    mood: "info",
  }),
};

const OPENERS: Record<JarvisTone, Record<Mood, string[]>> = {
  coach: { win: ["Great work!", "That's how it's done.", "Huge."], warn: ["Let's get ahead of this.", "Quick course-correct:"], info: ["Here's your move:"] },
  friend: { win: ["Nice!", "Love this.", "Look at you!"], warn: ["Heads up:", "Just so you know:"], info: ["Hey!", "Quick one:"] },
  direct: { win: [], warn: [], info: [] },
};

/** Builds the final title and text. `brief` drops the opener (Jarvis learned the user prefers shorter messages). */
export function composeMessage(kind: string, facts: F, tone: JarvisTone, opts: { brief?: boolean; seed?: number } = {}) {
  const p = (KINDS[kind] ?? (() => ({ headline: s(facts, "headline"), fact: s(facts, "text"), mood: "info" as Mood })))(facts);
  const openers = OPENERS[tone][p.mood];
  const opener = !opts.brief && openers.length ? openers[(opts.seed ?? 0) % openers.length] : "";
  const parts = tone === "direct" ? [p.fact, p.ask] : [opener, p.fact, p.ask];
  return { title: p.headline, body: parts.filter(Boolean).join(" ") };
}

/** What a money push says on the lock screen while the Money lock is on: no amounts, no merchants (research rule 6). */
export const LOCKED_MONEY_PUSH = { title: "Money heads-up", body: "Something in your money is worth a look. Tap to see it." };
/** The "did you do it?" check-ins say nothing about what it was on a lock screen: the card says it once opened. */
export const PRIVATE_CHECK_PUSH = { title: "A quick check", body: "A couple of things from the last few days: did they happen? Tap to answer." };
/** Fact keys that are money, and any text with a dollar amount, stay off the lock screen while the Money lock is on. */
const MONEY_FACT_KEYS = new Set(["money", "spentCents", "budgetCents"]);
export const hasAmount = (v: unknown) =>
  typeof v === "string" && /[$€£¥]\s?\d|\d\s?(?:dollars?|bucks|usd|euros?|eur|pounds?|gbp)\b|\b(?:usd|eur|gbp)\s?\d/i.test(v);

/**
 * A push notification: the headline as the title and one line with what was noticed and why, then the fix or
 * next step. No opener, so the fact is the first thing on a lock screen. Null for kinds with no wording here.
 * With the Money lock on, a money message is only "Money heads-up", and other messages lose their money facts.
 */
export function pushText(kind: string, facts: F, opts: { moneyLocked?: boolean; topic?: string } = {}) {
  if (opts.moneyLocked && opts.topic === "money") return LOCKED_MONEY_PUSH;
  const safe = opts.moneyLocked ? Object.fromEntries(Object.entries(facts).filter(([k, v]) => !MONEY_FACT_KEYS.has(k) && !hasAmount(v))) : facts;
  const p = KINDS[kind]?.(safe);
  if (!p) return null;
  return { title: p.headline, body: [p.fact, p.ask].filter(Boolean).join(" ").replace(/\s+/g, " ").trim() };
}

/**
 * What the skyling's pushes are, for Settings → Notifications. It has to match `pushImportant` in
 * services/proactive/engine.ts: reviews plus urgent or important messages, `pushLimit` in 24 hours, quiet hours.
 * `reminders` is the To-do reminders switch on the same page; they're mentioned only while it's on.
 */
export function pushSummary(name: string, s: { pushLimit: number; quietStart: string; quietEnd: string }, reminders: boolean, stars = false) {
  if (s.pushLimit <= 0) return `${name} keeps everything in the app and sends no notifications of its own.${reminders ? " To-do reminders still come." : ""}`;
  const quiet = s.quietStart === s.quietEnd ? "No quiet hours." : `None from ${clock(s.quietStart)} to ${clock(s.quietEnd)}.`;
  return [
    `${name} sends up to ${plural(s.pushLimit, "notification")} a day: your morning brief, evening wrap-up and weekly and monthly reviews, plus anything urgent or important it notices, like a bill your checking can't cover.`,
    "Each one says in one line what it noticed and why, with the next step.",
    quiet,
    reminders && stars
      ? "To-do reminders and star notes don't count toward the limit."
      : reminders
        ? "To-do reminders don't count toward the limit."
        : stars
          ? "Star notes don't count toward the limit."
          : null,
  ]
    .filter(Boolean)
    .join(" ");
}

/** Plain names for each kind, for Settings (What Jarvis knows). */
export const KIND_LABELS: Record<string, string> = {
  email_brief: "Morning email brief",
  spending_pace: "Spending pace in a budget",
  budget_pace: "A limit you're on pace to pass",
  budget_over: "A limit you passed",
  goal_milestone: "Goal milestones",
  deadline_conflict: "Deadlines that clash with shifts",
  exam_study: "Study time before exams",
  pile_up: "A full day you told me about",
  start_earlier: "A head start on big assignments",
  paper_pack: "Sources for papers and essays",
  exam_eve: "One more practice round before an exam",
  sunday_learned: "What Sunday learned from your week",
  subscription_total: "What your subscriptions add up to",
  bill_short: "Bills you might be short for",
  bill_due: "Bills coming due",
  payday_split: "Payday plans",
  task_streak: "To-do streaks",
  promise_check: "Promise check-ins",
  promise_kept: "Promises you kept",
  overdue_check: "Did you do it? check-ins",
  submission_seen: "Handed-in emails",
  saved_more: "Saving more than usual",
  overdue_tasks: "Overdue to-dos",
  unusual_spend: "Unusual charges",
  morning_brief: "Morning brief",
  evening_wrap: "Evening wrap-up",
  weekly_review: "Sunday weekly review",
  monthly_review: "Monthly review",
  goal_forecast: "Goal forecasts",
  habit_streak: "Habit streaks",
  habit_struggle: "Habits off track",
  subscription_price_up: "Subscription price increases",
  trial_ending: "Free trials ending",
  new_subscription: "New subscriptions",
  subscription_overlap: "Subscriptions that do the same job",
  double_charge: "Possible double charges",
  review_transactions: "Transactions to categorize",
  week_ahead: "Sunday week ahead",
  bank_fees: "Bank fees",
  savings_found: "Cheaper bills found",
  question: "Get-to-know questions",
  weekly_learned: "What I learned this week",
  consent: "Asking to learn",
};

export const TONES: Record<JarvisTone, { label: string; hint: string }> = {
  coach: { label: "Coach", hint: "Motivating, holds you to your goals" },
  friend: { label: "Friend", hint: "Casual and warm" },
  direct: { label: "Straight to the point", hint: "Short, numbers only" },
};

/** Example situations for the live preview in settings. */
export const PREVIEW_SAMPLES: { kind: string; facts: F }[] = [
  { kind: "spending_pace", facts: { category: "Food", spentCents: 8600, overCents: 3000, fromCategory: "Fun", moveCents: 3000 } },
  { kind: "goal_milestone", facts: { goal: "Paris", percent: 50, weeksAhead: 3 } },
  { kind: "deadline_conflict", facts: { assignment: "Your essay", dueDay: "Friday", shiftWhen: "Thursday night", blockWhen: "2 hours on Wednesday" } },
];
