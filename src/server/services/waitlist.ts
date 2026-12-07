import { and, asc, count, eq, inArray, isNotNull, isNull, lt, notInArray, or, sql, type SQL } from "drizzle-orm";
import { adminEmails } from "../auth/admin";
import type { Database } from "../db/client";
import { adminActions, appAccess, users, waitlistReferrals } from "../db/schema";
import type { Tx } from "../db/with-user";
import { COMPANION_KEYS } from "@/lib/companions";

/**
 * The waitlist (owner, 2026-11-11; docs/backlog/2026-11-11-audit-and-waitlist.md). Everyone is "waiting" in sign-up
 * order until the owner accepts them in HQ; the queue only closes the app while the owner's switch is on. Access is
 * separate from the plan: being let in never gives Pro. Accounts live on `users` (no RLS), like invites.
 */

export type AccessSettings = { waitlistOn: boolean; launchNote: string | null };

/** The owner's switch and launch line. No row yet means the waitlist is off. */
export async function accessSettings(db: Database): Promise<AccessSettings> {
  const [r] = await db.select({ on: appAccess.waitlistOn, note: appAccess.launchNote }).from(appAccess).where(eq(appAccess.id, "app"));
  return { waitlistOn: r?.on ?? false, launchNote: r?.note ?? null };
}

type Person = { email: string; accountKind: "standard" | "demo"; access?: "waiting" | "in" };

/** Admins and the demo account are always in, whatever their row says. */
export function alwaysIn(u: Pick<Person, "email" | "accountKind">, env: Record<string, string | undefined> = process.env) {
  return u.accountKind === "demo" || adminEmails(env).includes(u.email.trim().toLowerCase());
}

/** Whether this person can use the app right now. */
export function canUseApp(u: Person, waitlistOn: boolean, env: Record<string, string | undefined> = process.env) {
  return !waitlistOn || u.access === "in" || alwaysIn(u, env);
}

/** An account the under-13 lock closed (preferences.ageBlockedAt): it never holds a place or gets let in. */
export const notAgeLocked = () => sql`not (${users.preferences} ? 'ageBlockedAt')`;

/** Who holds a place in line: waiting, not suspended, not age-locked, not the demo account, not an admin. */
export function inLine(): SQL {
  const admins = adminEmails();
  return and(
    eq(users.access, "waiting"),
    isNull(users.suspendedAt),
    notAgeLocked(),
    eq(users.accountKind, "standard"),
    admins.length ? notInArray(sql`lower(${users.email})`, admins) : undefined,
  )!;
}

/** This person's place (1 = next to be let in), or null when they aren't in line. */
export async function waitlistPlace(db: Database, userId: string): Promise<number | null> {
  const [me] = await db
    .select({ rank: users.waitlistRank })
    .from(users)
    .where(and(eq(users.id, userId), inLine()));
  if (!me) return null;
  const [r] = await db
    .select({ n: count() })
    .from(users)
    .where(and(inLine(), lt(users.waitlistRank, me.rank)));
  return (r?.n ?? 0) + 1;
}

/** How many people are waiting. */
export async function waitingCount(db: Database): Promise<number> {
  const [r] = await db.select({ n: count() }).from(users).where(inLine());
  return r?.n ?? 0;
}

/** The next people in line, first first (for the owner's batch preview). */
export async function nextInLine(db: Database, n: number): Promise<{ id: string; name: string; email: string; createdAt: Date }[]> {
  const take = Math.max(0, Math.min(Math.floor(n), 500));
  if (!take) return [];
  return db
    .select({ id: users.id, name: users.name, email: users.email, createdAt: users.createdAt })
    .from(users)
    .where(inLine())
    .orderBy(asc(users.waitlistRank))
    .limit(take);
}

/**
 * Lets these people in (the exact ones the owner confirmed). Safe to retry: someone already in is left alone and
 * reported as such. The demo account is never touched. It grants app access only, never a plan.
 */
export async function acceptUsers(db: Database, ids: string[]): Promise<{ accepted: string[]; already: string[] }> {
  const want = [...new Set(ids)];
  if (!want.length) return { accepted: [], already: [] };
  const rows = await db
    .update(users)
    .set({ access: "in", acceptedAt: new Date() })
    .where(and(inArray(users.id, want), eq(users.access, "waiting"), eq(users.accountKind, "standard"), notAgeLocked()))
    .returning({ id: users.id });
  const accepted = rows.map((r) => r.id);
  const done = new Set(accepted);
  return { accepted, already: want.filter((id) => !done.has(id)) };
}

/**
 * Inside the iPhone app a waiting account is let in the moment it opens the app (owner, 2026-12-06, via the COO: "straight
 * into setup, no waitlist inside the app"). The caller says it came from the shell; this does the same as an HQ acceptance
 * (`access = 'in'`, `accepted_at`), under the queue lock, and writes an `admin_actions` row ("waitlist.in_via_app", no
 * actor) so history shows it. Safe to re-run: someone already in is left alone and gets no second row. Never for an
 * age-locked, suspended, demo or deleted account, and never a plan. Returns true when this call let them in.
 *
 * RISK, said plainly: the caller recognises the app only by its user agent (`LifeFlowApp`, lib/shell-route.ts), which anyone
 * can fake, so someone could skip the waitlist from a browser by sending it. That is accepted: the waitlist is a
 * launch-pacing tool, not a security boundary, and being let in unlocks nothing private or paid (no plan, no one else's data).
 */
export async function letInThroughApp(db: Database, userId: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    await lockQueue(tx);
    const [row] = await tx
      .update(users)
      .set({ access: "in", acceptedAt: new Date() })
      .where(and(eq(users.id, userId), eq(users.access, "waiting"), eq(users.accountKind, "standard"), isNull(users.suspendedAt), notAgeLocked()))
      .returning({ id: users.id, email: users.email });
    if (!row) return false;
    await tx
      .insert(adminActions)
      .values({ actorEmail: "app", action: "waitlist.in_via_app", targetUserId: row.id, targetEmail: row.email, metadata: { via: "ios_app" } });
    return true;
  });
}

/**
 * Moves this person ahead of the one just above them in line (a referral, step 5 of the backlog). First place stays
 * first and nothing is banked. One move at a time across the whole queue (a transaction lock), so concurrent moves
 * can't lose or duplicate a place. Returns false when they're first or not in line.
 */
export async function moveUpOne(db: Database | Tx, userId: string): Promise<boolean> {
  // Inside a transaction already (a referral credit), run in it so the credit and the move commit together.
  return db.transaction((tx) => moveUpOneIn(tx, userId));
}

/**
 * One change to the queue at a time (held until the transaction ends). A caller that also changes a user row or inserts a
 * row pointing at a user takes this FIRST, before those row locks, or two of them can wait on each other (a deadlock).
 */
export async function lockQueue(tx: Tx) {
  await tx.execute(sql`select pg_advisory_xact_lock(hashtext('lifeflow:waitlist'))`);
}

async function moveUpOneIn(tx: Tx, userId: string): Promise<boolean> {
  await lockQueue(tx);
  const [me] = await tx
    .select({ rank: users.waitlistRank })
    .from(users)
    .where(and(eq(users.id, userId), inLine()));
  if (!me) return false;
  const [above] = await tx
    .select({ id: users.id, rank: users.waitlistRank })
    .from(users)
    .where(and(inLine(), lt(users.waitlistRank, me.rank)))
    .orderBy(sql`${users.waitlistRank} desc`)
    .limit(1);
  if (!above) return false;
  // One statement swaps both places (the unique check runs at the end of the statement).
  await tx
    .update(users)
    .set({ waitlistRank: sql`case when ${users.id} = ${userId} then ${above.rank}::bigint else ${me.rank}::bigint end` })
    .where(inArray(users.id, [userId, above.id]));
  return true;
}

/** A stable, anonymous name for someone in line: a skyling and four digits from their id. Never their name or email. */
export function anonLabel(id: string): { label: string; companion: (typeof COMPANION_KEYS)[number] } {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const companion = COMPANION_KEYS[h % COMPANION_KEYS.length];
  const name = companion.charAt(0).toUpperCase() + companion.slice(1);
  return { label: `${name} ${String(1000 + (h % 9000))}`, companion };
}

export type FrontRow = { place: number; label: string; companion: string; me: boolean };

/**
 * One rule for "friends" everywhere (the waitlist page and Settings > Invite): `friends` have confirmed their email and
 * counted (a referral row with a credit), `pending` signed up with this link and haven't confirmed yet. Friends who joined
 * before referral boosts launched (`referral_counts` false) are never pending: confirming won't move anyone (owner, 2026-11-12).
 */
export async function friendCounts(db: Database, userId: string): Promise<{ friends: number; pending: number }> {
  const [{ friends }] = await db
    .select({ friends: count() })
    .from(waitlistReferrals)
    .where(and(eq(waitlistReferrals.inviterId, userId), isNotNull(waitlistReferrals.creditedAt)));
  const [{ pending }] = await db
    .select({ pending: count() })
    .from(users)
    .where(and(eq(users.invitedBy, userId), isNull(users.emailVerifiedAt), eq(users.referralCounts, true), eq(users.accountKind, "standard")));
  return { friends, pending };
}

/** What the waitlist page shows one person: their place, the front of the line (anonymous), and friends from their link. */
export async function waitlistPage(db: Database, userId: string) {
  const [settings, place, waiting] = [await accessSettings(db), await waitlistPlace(db, userId), await waitingCount(db)];
  const front = await db.select({ id: users.id }).from(users).where(inLine()).orderBy(asc(users.waitlistRank)).limit(10);
  const { friends, pending } = await friendCounts(db, userId);
  const [me] = await db
    .select({ verifiedAt: users.emailVerifiedAt, invitedBy: users.invitedBy, counts: users.referralCounts })
    .from(users)
    .where(eq(users.id, userId));
  return {
    emailVerified: !!me?.verifiedAt,
    // only when confirming really counts for the friend who invited them
    invited: !!me?.invitedBy && !!me?.counts,
    pending,
    ...settings,
    place,
    waiting,
    friends,
    front: front.map((r, i): FrontRow => ({ place: i + 1, ...anonLabel(r.id), me: r.id === userId })),
  };
}

/**
 * For jobs and intake that run without a session (crons, texts, Apple Health, forwarded email): the people the app is
 * open to right now. Undefined while the switch is off (everyone), so callers can pass it straight to `and(...)`.
 */
export async function openToApp(db: Database): Promise<SQL | undefined> {
  if (!(await accessSettings(db)).waitlistOn) return undefined;
  const admins = adminEmails();
  return or(eq(users.access, "in"), eq(users.accountKind, "demo"), admins.length ? inArray(sql`lower(${users.email})`, admins) : undefined);
}

/** Whether one account may use the app right now (the same rule as `canUseApp`, read from the database). */
export async function appOpenFor(db: Database, userId: string): Promise<boolean> {
  const [u] = await db.select({ email: users.email, accountKind: users.accountKind, access: users.access }).from(users).where(eq(users.id, userId));
  if (!u) return false;
  return canUseApp(u, (await accessSettings(db)).waitlistOn);
}
