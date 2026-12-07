import { and, count, eq, like, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "../db/client";
import { hqGrowth, hqMissions, users } from "../db/schema";
import { adminEmails } from "../auth/admin";
import { cleanLine, HqError, timed } from "../hq/validate";
import {
  AI_TOOLS,
  CONNECT,
  DEPT,
  JOURNEY_STEPS,
  MISSION_STATUS,
  MOVES,
  READING_STEPS,
  STORE_ITEMS,
  STORE_SEED,
  STORE_STATES,
  moveDetail,
  moveMarker,
  moveNumber,
  moveTitle,
  type AiTool,
  type JourneyStep,
  type Move,
  type ReadingStep,
  type StoreEntry,
  type StoreRecord,
} from "../hq/growth";
import { scrubHqText } from "./hq";
import { inLine } from "./waitlist";

/**
 * HQ's Growth page (owner, 2026-12-07): the journey from "found" to "came back", the ten moves, the store listing, what AI tools
 * say about us and the four skills. Real records only. Our own database gives counts (sign-ups, the waitlist, let in, set up, seen
 * again); everything outside it (search, visits, store page views, downloads) is a number an agent read from Search Console or
 * App Store Connect and posted through /api/hq/report, shown with its period, or "Not connected yet" with the one thing that
 * connects it. Never an estimate, never 0 for unknown. Owner operations data: no RLS, no user content.
 */

const DAY = 86_400_000;

export type StepNumber = {
  step: JourneyStep;
  /** The number, or null when there is none to show. Never 0 standing in for unknown. */
  value: number | null;
  /** What the number counts, in a few words ("search clicks"). */
  what: string | null;
  /** The period or the date it was read ("all time", "last 28 days"). */
  period: string | null;
  /** Small extra facts one tap deeper, each a plain line. */
  detail: string[];
  /** Set only when there is no number because nothing is connected: the one thing that connects it. */
  connect: string | null;
  /** Set when our own records have no one to count yet (not a connection problem). */
  waiting: string | null;
};

export type GrowthJourney = { steps: StepNumber[] };

const pct = (n: number, of: number) => `${n} of ${of}`;

/** The people the page counts: standard accounts, never the owner's own. */
async function ownCounts(db: Database, now: Date) {
  const admins = adminEmails();
  const notAdmin = admins.length
    ? sql`lower(${users.email}) not in (${sql.join(
        admins.map((a) => sql`${a}`),
        sql`, `,
      )})`
    : sql`true`;
  const standard = and(eq(users.accountKind, "standard"), notAdmin)!;
  const weekAgo = new Date(now.getTime() - 7 * DAY);
  return timed(db, async (tx) => {
    const [all] = await tx.select({ n: count() }).from(users).where(standard);
    const [week] = await tx
      .select({ n: count() })
      .from(users)
      .where(and(standard, sql`${users.createdAt} >= ${weekAgo}`));
    const [waiting] = await tx.select({ n: count() }).from(users).where(inLine());
    const [letIn] = await tx
      .select({ n: count() })
      .from(users)
      .where(and(standard, eq(users.access, "in")));
    const [setup] = await tx
      .select({ n: count() })
      .from(users)
      .where(and(standard, sql`${users.preferences} ->> 'onboarding' = 'done'`));
    const [first] = (
      await tx.execute(sql`
        select count(*) filter (where preferences -> 'firstRun' ->> 'startedAt' is not null) as started,
               count(*) filter (where preferences -> 'firstRun' ->> 'proofAt' is not null) as proofs
        from users where account_kind = 'standard'`)
    ).rows as { started: string; proofs: string }[];
    // "Came back": signed up at least a day (or a week) ago and seen again at least that long after signing up. Counted from the
    // app's own session records (last_seen_at, stamped every ten minutes of use), so it is a count of people, never a guess.
    const [back] = (
      await tx.execute(sql`
        select count(*) filter (where created_at <= ${new Date(now.getTime() - DAY)}) as e1,
               count(*) filter (where created_at <= ${new Date(now.getTime() - DAY)} and seen >= created_at + interval '1 day') as r1,
               count(*) filter (where created_at <= ${new Date(now.getTime() - 7 * DAY)}) as e7,
               count(*) filter (where created_at <= ${new Date(now.getTime() - 7 * DAY)} and seen >= created_at + interval '7 days') as r7,
               count(*) filter (where seen >= ${new Date(now.getTime() - DAY)}) as today,
               count(*) filter (where seen >= ${new Date(now.getTime() - 7 * DAY)}) as week
        from (
          select u.id, u.created_at, max(s.last_seen_at) as seen
          from users u left join sessions s on s.user_id = u.id
          where u.account_kind = 'standard' ${
            admins.length
              ? sql`and lower(u.email) not in (${sql.join(
                  admins.map((a) => sql`${a}`),
                  sql`, `,
                )})`
              : sql``
          }
          group by u.id, u.created_at
        ) t`)
    ).rows as Record<string, string>[];
    const medians = (
      await tx.execute(sql`
        select extract(epoch from ((preferences -> 'firstRun' ->> 'proofAt')::timestamptz - (preferences -> 'firstRun' ->> 'startedAt')::timestamptz)) as s
        from users where account_kind = 'standard' and preferences -> 'firstRun' ->> 'proofAt' is not null limit 5000`)
    ).rows
      .map((r) => Number((r as { s: string }).s))
      .filter((n) => Number.isFinite(n) && n >= 0)
      .sort((a, b) => a - b);
    const n = (v: unknown) => Number(v ?? 0);
    return {
      signups: all?.n ?? 0,
      week: week?.n ?? 0,
      waiting: waiting?.n ?? 0,
      letIn: letIn?.n ?? 0,
      setup: setup?.n ?? 0,
      started: n(first?.started),
      proofs: n(first?.proofs),
      medianSecs: medians.length ? Math.round(medians[Math.min(medians.length - 1, Math.floor(0.5 * medians.length))]) : null,
      e1: n(back?.e1),
      r1: n(back?.r1),
      e7: n(back?.e7),
      r7: n(back?.r7),
      seenToday: n(back?.today),
      seenWeek: n(back?.week),
    };
  });
}

type Reading = { value: number; period: string; what: string | null; asOf: string };

const READ_KEY = (s: ReadingStep) => `reading:${s}`;

function toReading(data: Record<string, unknown> | undefined): Reading | null {
  if (!data) return null;
  const v = data.value;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0 || typeof data.period !== "string" || typeof data.asOf !== "string") return null;
  return { value: v, period: data.period, what: typeof data.what === "string" ? data.what : null, asOf: data.asOf };
}

export type AiCheck = {
  ranOn: string;
  prompts: number;
  tools: { tool: AiTool; named: number; correct: number | null }[];
  note: string | null;
  file: string | null;
};

function toAiCheck(data: Record<string, unknown> | undefined): AiCheck | null {
  const p = aiCheckSchema.safeParse(data);
  return p.success
    ? { ...p.data, note: p.data.note ?? null, file: p.data.file ?? null, tools: p.data.tools.map((t) => ({ ...t, correct: t.correct ?? null })) }
    : null;
}

export async function growthJourney(db: Database, now: Date): Promise<GrowthJourney> {
  const [own, rows] = await Promise.all([ownCounts(db, now), timed(db, (tx) => tx.select().from(hqGrowth).where(like(hqGrowth.key, "reading:%")))]);
  const readings = new Map(rows.map((r) => [r.key, toReading(r.data)]));
  const ai = toAiCheck((await timed(db, (tx) => tx.select().from(hqGrowth).where(eq(hqGrowth.key, "ai_check"))))[0]?.data);
  const base = { what: null, period: null, detail: [] as string[], connect: null, waiting: null };
  const outside = (step: ReadingStep): StepNumber => {
    const r = readings.get(READ_KEY(step));
    if (!r) return { ...base, step, value: null, connect: CONNECT[step] };
    return { ...base, step, value: r.value, what: r.what, period: r.period, detail: [`Read on ${r.asOf}.`] };
  };
  const found = outside("found");
  if (ai) {
    const named = ai.tools.reduce((s, t) => s + t.named, 0);
    found.detail.push(
      `AI answers on ${ai.ranOn}: named in ${pct(named, ai.prompts * ai.tools.length)} answers (${ai.prompts} prompts, ${ai.tools.length} tools).`,
    );
  }
  const signups: StepNumber = {
    ...base,
    step: "signups",
    value: own.signups,
    what: own.signups === 1 ? "account" : "accounts",
    period: "all time",
    detail: [`${own.week} in the last 7 days.`, `${own.waiting} on the waitlist, ${own.letIn} let in.`],
  };
  const setupLines = [`${pct(own.setup, own.signups)} accounts finished setup.`];
  if (own.started > 0) {
    setupLines.push(
      `${pct(own.proofs, own.started)} who opened setup were shown the first look at their week${own.medianSecs != null ? `, in ${own.medianSecs} seconds at the middle` : ""}.`,
    );
  }
  const setup: StepNumber =
    own.signups === 0
      ? { ...base, step: "setup", value: null, waiting: "Nobody has signed up yet." }
      : { ...base, step: "setup", value: own.setup, what: "set up", period: "all time", detail: setupLines };
  const back: StepNumber =
    own.e1 === 0
      ? {
          ...base,
          step: "cameback",
          value: null,
          waiting: "Nobody has been signed up for a day yet.",
          detail: [`${own.seenToday} seen today, ${own.seenWeek} this week.`],
        }
      : {
          ...base,
          step: "cameback",
          value: own.r1,
          what: `of ${own.e1}`,
          period: "all time",
          detail: [
            own.e7 === 0 ? "Day 7: nobody has been signed up for a week yet." : `Day 7: ${pct(own.r7, own.e7)} came back after a week.`,
            `${own.seenToday} seen today, ${own.seenWeek} this week.`,
            "Counted from the app's own session records.",
          ],
        };
  const by: Record<JourneyStep, StepNumber> = {
    found,
    visits: outside("visits"),
    pageviews: outside("pageviews"),
    downloads: outside("downloads"),
    signups,
    setup,
    cameback: back,
  };
  return { steps: JOURNEY_STEPS.map((s) => by[s]) };
}

// ---------- the ten moves ----------

export type MoveRow = {
  n: number;
  title: string;
  who: string;
  dept: string | null;
  measure: string;
  effort: string;
  priority: Move["priority"];
  /** The mission's real status, or null when the move has not been added to HQ yet. */
  status: string | null;
  statusLabel: string;
  progress: string | null;
  result: string | null;
  plan: string | null;
};

export async function growthMoves(db: Database): Promise<MoveRow[]> {
  const rows = await timed(db, (tx) => tx.select().from(hqMissions).where(like(hqMissions.detail, "Getting found, move %")));
  const by = new Map<number, (typeof rows)[number]>();
  for (const r of rows) {
    const n = moveNumber(r.detail);
    // Two for one move (a hand-made copy): the newest wins.
    if (n && (!by.has(n) || by.get(n)!.createdAt < r.createdAt)) by.set(n, r);
  }
  return MOVES.map((m) => {
    const r = by.get(m.n);
    return {
      n: m.n,
      title: m.title,
      who: m.who,
      dept: DEPT[r?.role ?? m.role] ?? null,
      measure: m.measure,
      effort: m.effort,
      priority: m.priority,
      status: r?.status ?? null,
      statusLabel: r ? (MISSION_STATUS[r.status] ?? r.status) : "Not added yet",
      progress: r?.progress ? scrubHqText(r.progress) : null,
      result: r?.result ? scrubHqText(r.result) : null,
      plan: m.underway?.plan ?? null,
    };
  });
}

/** Adds the ten moves as missions and the store record. Safe to run again and again: a move already there (by its marker, any status) is left alone. */
export async function seedGrowth(db: Database): Promise<{ addedMoves: number; addedStore: boolean }> {
  return db.transaction(async (tx) => {
    // One run at a time, so two deploys can't each add a copy.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext('hq_growth_seed'))`);
    let addedMoves = 0;
    for (const m of MOVES) {
      const [have] = await tx
        .select({ id: hqMissions.id })
        .from(hqMissions)
        .where(like(hqMissions.detail, `${moveMarker(m.n)}%`))
        .limit(1);
      if (have) continue;
      await tx.insert(hqMissions).values({
        role: m.role,
        title: moveTitle(m),
        detail: moveDetail(m),
        priority: m.priority,
        status: m.underway ? "doing" : "todo",
        progress: m.underway?.progress ?? null,
        startedAt: m.underway ? new Date() : null,
        source: "import",
      });
      addedMoves++;
    }
    const added = await tx
      .insert(hqGrowth)
      .values({ key: "store", data: STORE_SEED as unknown as Record<string, unknown> })
      .onConflictDoNothing()
      .returning({ key: hqGrowth.key });
    return { addedMoves, addedStore: added.length > 0 };
  });
}

// ---------- the store ----------

const entrySchema = z.object({
  state: z.enum(STORE_STATES),
  value: z.string().nullable(),
  note: z.string().nullable(),
  at: z.string().nullable(),
});

export async function readStore(db: Database): Promise<{ store: StoreRecord; recorded: boolean }> {
  const [row] = await timed(db, (tx) => tx.select().from(hqGrowth).where(eq(hqGrowth.key, "store")));
  const store = { ...STORE_SEED } as StoreRecord;
  if (!row) return { store, recorded: false };
  for (const item of STORE_ITEMS) {
    const p = entrySchema.safeParse((row.data as Record<string, unknown>)[item]);
    if (p.success) store[item] = { ...p.data, value: p.data.value && scrubHqText(p.data.value), note: p.data.note && scrubHqText(p.data.note) };
  }
  return { store, recorded: true };
}

const text = (max: number) => z.string().transform(cleanLine).pipe(z.string().min(1).max(max));
const storeInput = z.object({
  item: z.enum(STORE_ITEMS),
  state: z.enum(STORE_STATES).optional(),
  value: text(160).nullable().optional(),
  note: text(240).nullable().optional(),
});

/** The App Store lead updates one part of the listing. Only the fields sent change; the rest stay. */
export async function recordStoreItem(db: Database, input: unknown, now = new Date()): Promise<StoreEntry> {
  const p = storeInput.safeParse(input);
  if (!p.success)
    throw new HqError(
      `The store update isn't right: ${p.error.issues[0]?.message ?? "check the fields"} (item ${STORE_ITEMS.join(", ")}; state ${STORE_STATES.join(", ")}).`,
    );
  const d = p.data;
  if (d.state === undefined && d.value === undefined && d.note === undefined) throw new HqError("Send a state, a value or a note.");
  return db.transaction(async (tx) => {
    await tx
      .insert(hqGrowth)
      .values({ key: "store", data: STORE_SEED as unknown as Record<string, unknown> })
      .onConflictDoNothing();
    const [row] = await tx.select().from(hqGrowth).where(eq(hqGrowth.key, "store")).for("update");
    const data = { ...(row?.data ?? {}) } as Record<string, unknown>;
    const cur = entrySchema.safeParse(data[d.item]);
    const base: StoreEntry = cur.success ? cur.data : STORE_SEED[d.item];
    const next: StoreEntry = {
      state: d.state ?? base.state,
      value: d.value === undefined ? base.value : d.value,
      note: d.note === undefined ? base.note : d.note,
      at: now.toISOString(),
    };
    data[d.item] = next;
    await tx.update(hqGrowth).set({ data, updatedAt: now }).where(eq(hqGrowth.key, "store"));
    return next;
  });
}

// ---------- the numbers read from outside ----------

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "must be a date like 2026-12-07");
const readingInput = z.object({
  step: z.enum(READING_STEPS),
  value: z.number().int().min(0).max(1_000_000_000),
  period: text(40),
  what: text(40).nullable().optional(),
  asOf: dateStr,
});

/** An agent posts one number it read from Search Console, visit counting or App Store Connect, with its period. */
export async function recordReading(db: Database, input: unknown, now = new Date()): Promise<void> {
  const p = readingInput.safeParse(input);
  if (!p.success) throw new HqError(`The reading isn't right: ${p.error.issues[0]?.message ?? "check the fields"} (step ${READING_STEPS.join(", ")}).`);
  const d = p.data;
  const when = Date.parse(`${d.asOf}T00:00:00Z`);
  if (!Number.isFinite(when) || when > now.getTime() + DAY) throw new HqError("The reading's date can't be in the future.");
  const data = { value: d.value, period: d.period, what: d.what ?? null, asOf: d.asOf };
  await db
    .insert(hqGrowth)
    .values({ key: READ_KEY(d.step), data })
    .onConflictDoUpdate({ target: hqGrowth.key, set: { data, updatedAt: now } });
}

// ---------- what AI tools say about us ----------

const aiCheckSchema = z.object({
  ranOn: dateStr,
  prompts: z.number().int().min(1).max(100),
  tools: z
    .array(z.object({ tool: z.enum(AI_TOOLS), named: z.number().int().min(0).max(100), correct: z.number().int().min(0).max(100).nullish() }))
    .min(1)
    .max(5),
  note: z.string().max(240).nullish(),
  file: z.string().max(160).nullish(),
});

/** The marketer records one monthly check (a run by hand in each tool's free version; never a paid run on its own). */
export async function recordAiCheck(db: Database, input: unknown, now = new Date()): Promise<void> {
  const raw = input as Record<string, unknown> | null;
  const clean =
    raw && typeof raw === "object"
      ? { ...raw, note: typeof raw.note === "string" ? cleanLine(raw.note) : raw.note, file: typeof raw.file === "string" ? cleanLine(raw.file) : raw.file }
      : input;
  const p = aiCheckSchema.safeParse(clean);
  if (!p.success) throw new HqError(`The AI check isn't right: ${p.error.issues[0]?.message ?? "check the fields"} (tools ${AI_TOOLS.join(", ")}).`);
  const d = p.data;
  if (new Set(d.tools.map((t) => t.tool)).size !== d.tools.length) throw new HqError("Each tool once.");
  if (d.tools.some((t) => t.named > d.prompts || (t.correct != null && t.correct > t.named)))
    throw new HqError("Named can't be more than the prompts, and correct can't be more than named.");
  if (Date.parse(`${d.ranOn}T00:00:00Z`) > now.getTime() + DAY) throw new HqError("The check's date can't be in the future.");
  const data = { ...d, note: d.note ?? null, file: d.file ?? null } as Record<string, unknown>;
  await db
    .insert(hqGrowth)
    .values({ key: "ai_check", data })
    .onConflictDoUpdate({ target: hqGrowth.key, set: { data, updatedAt: now } });
}

export type GrowthAiCheck = { ran: false; due: string } | { ran: true; check: AiCheck; nextDue: string };

/** The next check is a month after the last one; before any, it is due after launch. */
export async function growthAiCheck(db: Database): Promise<GrowthAiCheck> {
  const [row] = await timed(db, (tx) => tx.select().from(hqGrowth).where(eq(hqGrowth.key, "ai_check")));
  const check = toAiCheck(row?.data);
  if (!check) return { ran: false, due: "after launch, once skylingsapp.com and the store listing are live; then every month" };
  const d = new Date(`${check.ranOn}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + 1);
  return { ran: true, check, nextDue: d.toISOString().slice(0, 10) };
}
