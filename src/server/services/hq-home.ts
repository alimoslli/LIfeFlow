import { and, count, desc, eq, gte, inArray, isNotNull, ne, sql } from "drizzle-orm";
import type { Database } from "../db/client";
import { aiBudgets, errorReports, hqDuetNotes, hqGoal, sessions, users, type HqNoteStatus } from "../db/schema";
import { addDaysStr, localDateOf, startOfLocalDay, todayIn } from "@/lib/dates";
import { adminEmails } from "../auth/admin";
import { businessWeather, type BusinessWeather } from "../hq/weather";
import { cleanLine, HqError, timed } from "../hq/validate";
import { companyDay, companyKey, companyLimits, companyMonth } from "./ai-limits";
import { priceCoverage } from "./ai-prices";
import { scrubHqText } from "./hq";
import { inLine } from "./waitlist";

/**
 * What HQ's Home reads about the business (owner, 2026-12-01): counts from the company's own records, never a person's
 * name or content, never an estimate. A number with no record behind it is left out (null), never 0 and never guessed.
 */

export type HqBusiness = {
  waitlist: { waiting: number; inApp: number; today: number; joined24h: number; byInvite: number; days: number[] };
  using: { today: number; week: number };
  health: { kindsToday: number; hits24h: number; lastErrorAt: string | null; recentHits: number };
  ai: { measured: false; paused: boolean } | { measured: true; paused: boolean; todayCents: number; monthCents: number; limitCents: number; used: number };
};

const HOUR = 3_600_000;

export async function hqBusiness(db: Database, now: Date, tz: string): Promise<HqBusiness> {
  const today = todayIn(tz, now);
  const dayStarts = Array.from({ length: 7 }, (_, i) => addDaysStr(today, i - 6));
  const from = startOfLocalDay(dayStarts[0], tz);
  const admins = adminEmails();
  const standard = and(
    eq(users.accountKind, "standard"),
    admins.length
      ? sql`lower(${users.email}) not in (${sql.join(
          admins.map((a) => sql`${a}`),
          sql`, `,
        )})`
      : undefined,
  );
  const day = (n: number) => new Date(now.getTime() - n * 24 * HOUR);
  const caps = [
    companyKey(companyMonth(now), "micros"),
    companyKey(companyDay(now), "micros"),
    companyKey(companyMonth(now), "calls"),
    companyKey(companyDay(now), "calls"),
  ];
  const r = await timed(db, async (tx) => {
    const [waiting] = await tx.select({ n: count() }).from(users).where(inLine());
    const [inApp] = await tx
      .select({ n: count() })
      .from(users)
      .where(and(standard, eq(users.access, "in")));
    const [byInvite] = await tx
      .select({ n: count() })
      .from(users)
      .where(and(standard, isNotNull(users.invitedBy)));
    const [joined24h] = await tx
      .select({ n: count() })
      .from(users)
      .where(and(standard, gte(users.createdAt, day(1))));
    const created = await tx
      .select({ at: users.createdAt })
      .from(users)
      .where(and(standard, gte(users.createdAt, from)));
    const [seenToday] = await tx
      .select({ n: sql<number>`count(distinct ${sessions.userId})::int` })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(standard, gte(sessions.lastSeenAt, day(1))));
    const [seenWeek] = await tx
      .select({ n: sql<number>`count(distinct ${sessions.userId})::int` })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(standard, gte(sessions.lastSeenAt, day(7))));
    const [errs] = await tx
      .select({
        kinds24: sql<number>`count(*) filter (where ${errorReports.lastSeenAt} > ${day(1)})::int`,
        hits24: sql<number>`coalesce(sum(${errorReports.count}) filter (where ${errorReports.lastSeenAt} > ${day(1)}), 0)::int`,
        kindsToday: sql<number>`count(*) filter (where ${errorReports.firstSeenAt} >= ${startOfLocalDay(today, tz)})::int`,
        recent: sql<number>`coalesce(sum(${errorReports.count}) filter (where ${errorReports.firstSeenAt} > ${new Date(now.getTime() - 3 * HOUR)}), 0)::int`,
        last: sql<Date | null>`max(${errorReports.lastSeenAt})`,
      })
      .from(errorReports);
    const budgets = await tx.select().from(aiBudgets).where(inArray(aiBudgets.key, caps));
    return { waiting, inApp, byInvite, joined24h, created, seenToday, seenWeek, errs, budgets };
  });
  const perDay = dayStarts.map((d) => r.created.filter((c) => localDateOf(c.at, tz) === d).length);
  const used = (key: string) => {
    const b = r.budgets.find((x) => x.key === key);
    return b ? b.used + b.held : 0;
  };
  const c = companyLimits();
  const monthMicros = used(caps[0]);
  const dayMicros = used(caps[1]);
  const paused =
    monthMicros >= c.monthMicros ||
    dayMicros >= c.dayMicros ||
    (c.monthCalls != null && used(caps[2]) >= c.monthCalls) ||
    (c.dayCalls != null && used(caps[3]) >= c.dayCalls);
  const ai: HqBusiness["ai"] = priceCoverage().dollarsCounting
    ? {
        measured: true,
        paused,
        todayCents: Math.round(dayMicros / 10_000),
        monthCents: Math.round(monthMicros / 10_000),
        limitCents: Math.round(c.monthMicros / 10_000),
        used: Math.max(monthMicros / c.monthMicros, dayMicros / c.dayMicros),
      }
    : { measured: false, paused };
  const e = r.errs;
  return {
    waitlist: {
      waiting: r.waiting?.n ?? 0,
      inApp: r.inApp?.n ?? 0,
      today: perDay[6],
      joined24h: r.joined24h?.n ?? 0,
      byInvite: r.byInvite?.n ?? 0,
      days: perDay,
    },
    using: { today: r.seenToday?.n ?? 0, week: r.seenWeek?.n ?? 0 },
    health: {
      kindsToday: e?.kindsToday ?? 0,
      hits24h: e?.hits24 ?? 0,
      lastErrorAt: e?.last ? new Date(e.last).toISOString() : null,
      recentHits: e?.recent ?? 0,
    },
    ai,
  };
}

/** The weather, from the same records the tiles show plus how long his oldest card has waited. */
export function weatherOf(b: HqBusiness, oldestAskAt: string | null, now: Date): BusinessWeather {
  return businessWeather({
    recentErrorHits: b.health.recentHits,
    newErrorKindsToday: b.health.kindsToday,
    aiPaused: b.ai.paused,
    aiUsed: b.ai.measured ? b.ai.used : null,
    oldestAskHours: oldestAskAt ? (now.getTime() - Date.parse(oldestAskAt)) / HOUR : null,
    // Failed sign-ins aren't recorded anywhere yet, so they are never counted.
    signInFailures: null,
  });
}

/* ------------------------------------------------------------------------------------------------------------------
   This week's goal (set by the COO) and the notes Duet passed on (copied in by the COO). */

export type HqGoal = { title: string; target: number; done: number; nextStep: string | null };

export async function currentGoal(db: Database): Promise<HqGoal | null> {
  const [g] = await timed(db, (tx) => tx.select().from(hqGoal).where(eq(hqGoal.id, "goal")));
  return g ? { title: scrubHqText(g.title), target: g.target, done: g.done, nextStep: g.nextStep ? scrubHqText(g.nextStep) : null } : null;
}

const whole = (n: unknown, name: string, max = 100_000) => {
  if (typeof n !== "number" || !Number.isInteger(n) || n < 0 || n > max) throw new HqError(`${name} must be a whole number from 0 to ${max}.`);
  return n;
};

export async function setGoal(db: Database, input: { title: string; target: number; done: number; nextStep?: string | null }): Promise<HqGoal> {
  const title = cleanLine(String(input.title ?? ""));
  if (!title || title.length > 120) throw new HqError("The goal needs words, at most 120 characters.");
  const target = whole(input.target, "The target");
  if (target < 1) throw new HqError("The target must be at least 1.");
  const done = whole(input.done, "Now");
  const nextStep = input.nextStep ? cleanLine(input.nextStep) : null;
  if (nextStep && nextStep.length > 200) throw new HqError("The next step is too long (at most 200 characters).");
  await db
    .insert(hqGoal)
    .values({ id: "goal", title, target, done, nextStep })
    .onConflictDoUpdate({ target: hqGoal.id, set: { title, target, done, nextStep, updatedAt: new Date() } });
  return { title, target, done, nextStep };
}

export async function clearGoal(db: Database): Promise<void> {
  await db.delete(hqGoal).where(eq(hqGoal.id, "goal"));
}

export type DuetNote = { id: string; said: string; source: "ali" | "duet"; via: "connector" | null; status: HqNoteStatus; at: string };

export async function listDuetNotes(db: Database, limit = 3): Promise<DuetNote[]> {
  const rows = await timed(db, (tx) => tx.select().from(hqDuetNotes).orderBy(desc(hqDuetNotes.createdAt)).limit(limit));
  return rows.map((n) => ({ id: n.id, said: scrubHqText(n.said), source: n.source, via: n.via, status: n.status, at: n.createdAt.toISOString() }));
}

export async function addDuetNote(
  db: Database,
  input: { said: string; source: string; status: string; urgency?: "low" | "normal" | "high"; via?: "connector" },
): Promise<{ id: string }> {
  const said = cleanLine(String(input.said ?? ""));
  if (!said || said.length > 400) throw new HqError("The note needs words, at most 400 characters.");
  if (input.source !== "ali" && input.source !== "duet") throw new HqError("--source must be ali or duet.");
  if (input.status !== "passed" && input.status !== "built" && input.status !== "waiting") throw new HqError("--status must be passed, built or waiting.");
  const [row] = await db
    .insert(hqDuetNotes)
    .values({ said, source: input.source, status: input.status, urgency: input.urgency ?? "normal", via: input.via ?? null })
    .returning({ id: hqDuetNotes.id });
  return row;
}

/** `note done <id>`: it was built. */
export async function finishDuetNote(db: Database, id: string): Promise<void> {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) throw new HqError("That isn't a note id.");
  const rows = await db
    .update(hqDuetNotes)
    .set({ status: "built", updatedAt: new Date() })
    .where(and(eq(hqDuetNotes.id, id), ne(hqDuetNotes.status, "built")))
    .returning({ id: hqDuetNotes.id });
  if (!rows.length) {
    const [exists] = await db.select({ id: hqDuetNotes.id }).from(hqDuetNotes).where(eq(hqDuetNotes.id, id));
    if (!exists) throw new HqError("No note with that id.");
  }
}
