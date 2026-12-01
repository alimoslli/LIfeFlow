import { and, asc, eq, isNull } from "drizzle-orm";
import type { Admin } from "../auth/admin";
import type { Database } from "../db/client";
import { HQ_TRUSTS, hqHeadSettings, hqRoomMessages, type HqRole, type HqRoomChat, type HqTrust } from "../db/schema";
import { isHqRole } from "../hq/team";
import { BRIEF_MAX } from "../hq/layer";
import { cleanText, HqError, logActivity, logAdmin, timed, type Tx } from "../hq/validate";
import { LAYER } from "../hq/wording";
import { scrubHqText } from "./hq";

/**
 * The layer's records (owner, 2026-11-30; LAYER.md): the questions waiting for him and each head's trust setting. Owner
 * operations data only, never an app user's content. No AI is called here.
 */

/**
 * A brief as stored: a document, so its lines stay, but every line is scrubbed like any HQ text (links, emails, keys,
 * long numbers) and the whole is capped. Never run through the voice check.
 */
export function scrubBrief(raw: string): string {
  return cleanText(raw)
    .split("\n")
    .map((line) => scrubHqText(line))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, BRIEF_MAX);
}

/** A question from a head that he hasn't answered yet (held ones never count). */
export type OpenQuestion = { id: string; chat: HqRoomChat; from: HqRole | "staff"; body: string; createdAt: string };

export const OPEN_QUESTIONS_MAX = 20;

/** Every open question, oldest first. Out in the room (never held), from a head, not yet answered by him or by the head. */
export const openQuestions = (db: Database): Promise<OpenQuestion[]> => timed(db, (tx) => openQuestionsIn(tx));

export async function openQuestionsIn(tx: Tx): Promise<OpenQuestion[]> {
  const rows = await tx
    .select({ id: hqRoomMessages.id, chat: hqRoomMessages.chat, from: hqRoomMessages.fromRole, body: hqRoomMessages.body, at: hqRoomMessages.createdAt })
    .from(hqRoomMessages)
    .where(and(eq(hqRoomMessages.level, "question"), isNull(hqRoomMessages.answeredAt), eq(hqRoomMessages.held, false)))
    .orderBy(asc(hqRoomMessages.createdAt), asc(hqRoomMessages.id))
    .limit(OPEN_QUESTIONS_MAX);
  return (
    rows
      // Old Chief of Staff questions (HQ's own helper, retired 2026-12-01) were always in the room.
      .filter((r): r is typeof r & { from: HqRole | "staff" } => isHqRole(r.from) || r.from === "staff")
      .map((r) => ({ id: r.id, chat: r.chat, from: r.from, body: scrubHqText(r.body), createdAt: r.at.toISOString() }))
  );
}

/** How much each head tells him. A head with no row is on "everything". */
export async function headTrusts(db: Database): Promise<Partial<Record<HqRole, HqTrust>>> {
  const rows = await timed(db, (tx) => tx.select({ role: hqHeadSettings.role, trust: hqHeadSettings.trust }).from(hqHeadSettings));
  return Object.fromEntries(rows.map((r) => [r.role, r.trust]));
}

export async function trustOf(db: Database, role: HqRole): Promise<HqTrust> {
  return (await headTrusts(db))[role] ?? "everything";
}

/** The owner sets how much one head tells him. Recorded in the admin log. */
export async function setTrust(db: Database, admin: Admin, role: string, trust: string): Promise<HqTrust> {
  if (!isHqRole(role)) throw new HqError("Pick someone on the team.");
  if (!(HQ_TRUSTS as readonly string[]).includes(trust)) throw new HqError(LAYER.pickTrust);
  const t = trust as HqTrust;
  return db.transaction(async (tx) => {
    const [prev] = await tx.select({ trust: hqHeadSettings.trust }).from(hqHeadSettings).where(eq(hqHeadSettings.role, role));
    await tx
      .insert(hqHeadSettings)
      .values({ role, trust: t, updatedByEmail: admin.email })
      .onConflictDoUpdate({ target: hqHeadSettings.role, set: { trust: t, updatedByEmail: admin.email, updatedAt: new Date() } });
    if ((prev?.trust ?? "everything") !== t) {
      await logAdmin(tx, admin, "hq.trust", { role, from: prev?.trust ?? "everything", to: t });
      await logActivity(tx, { actor: "owner", role: "founder", kind: "trust", text: `Changed how much the ${role} tells him: ${t}` });
    }
    return t;
  });
}
