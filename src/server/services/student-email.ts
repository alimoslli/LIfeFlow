import { randomInt, timingSafeEqual } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { keyedHash } from "../crypto";
import type { Database } from "../db/client";
import { studentEmailCodes, users } from "../db/schema";
import type { UserScope } from "../db/with-user";
import { emailConfig, sendEmail, type EmailConfig } from "../integrations/email";
import { rateLimit } from "../rate-limit";

/**
 * School-email check for the student price (owner, 2026-12-09). The rules are email-confirm.ts's: a 6-digit code, a keyed hash bound
 * to the user, 10 minutes, 5 tries a code (and 10 a day), 3 sends an hour, single use, and "sent" only with the provider's id. Only
 * the school's domain is kept, never the address. A check lasts a year.
 */

export const STUDENT_CODE_TTL_MS = 10 * 60_000;
export const STUDENT_MAX_ATTEMPTS = 5;
export const STUDENT_TRIES_PER_DAY = 10;
export const STUDENT_SENDS_PER_HOUR = 3;
export const STUDENT_CHECK_MS = 365 * 86_400_000;

const FREE_MAIL = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com",
  "me.com",
  "aol.com",
  "proton.me",
  "protonmail.com",
]);

/** The domain of a school address (`.edu`, `.edu.xx`, `.ac.xx`), or null when it isn't one. */
export function schoolDomain(addr: string): string | null {
  const m = /^[^\s@]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/i.exec(addr.trim());
  if (!m) return null;
  const domain = m[1].toLowerCase();
  if (FREE_MAIL.has(domain)) return null;
  if (!/^([a-z0-9-]+\.)+(edu|(edu|ac)\.[a-z]{2})$/.test(domain)) return null;
  return domain;
}
export const isSchoolEmail = (addr: string): boolean => schoolDomain(addr) !== null;

const codeHash = (userId: string, code: string) => keyedHash("student-email-code", `${userId}:${code}`);
const same = (a: string, b: string) => {
  const x = Buffer.from(a, "hex");
  const y = Buffer.from(b, "hex");
  return x.length === y.length && timingSafeEqual(x, y);
};

export type StudentSendResult =
  { ok: true; id: string } | { ok: false; reason: "not_school" | "unavailable" | "too_many" | "failed" | "already"; why?: string };
export type StudentSendEmailFn = (cfg: EmailConfig, msg: Parameters<typeof sendEmail>[1]) => Promise<{ id: string }>;

export async function sendStudentCode(
  s: UserScope,
  addr: string,
  deps: { send?: StudentSendEmailFn; config?: EmailConfig | null; now?: number; code?: () => string } = {},
): Promise<StudentSendResult> {
  const domain = schoolDomain(addr);
  if (!domain) return { ok: false, reason: "not_school" };
  const cfg = deps.config === undefined ? emailConfig() : deps.config;
  if (!cfg) return { ok: false, reason: "unavailable" };
  if (await isVerifiedStudent(s, deps.now)) return { ok: false, reason: "already" };
  if (!(await rateLimit(s.tx as unknown as Database, `student-email:send:user:${s.userId}`, STUDENT_SENDS_PER_HOUR, 3600)).allowed) {
    return { ok: false, reason: "too_many" };
  }
  const now = deps.now ?? Date.now();
  const code = deps.code?.() ?? String(randomInt(0, 1_000_000)).padStart(6, "0");
  const row = { codeHash: codeHash(s.userId, code), school: domain, expiresAt: new Date(now + STUDENT_CODE_TTL_MS), attempts: 0, createdAt: new Date(now) };
  // Send first; the new code replaces the old only once the provider accepted it.
  try {
    const sent = await (deps.send ?? sendEmail)(cfg, {
      to: addr.trim(),
      subject: `${code} is your Skylings student code`,
      text: `Your Skylings student code is ${code}.\n\nIt works once, for 10 minutes. If you didn't ask for it, you can ignore this email.`,
      html: `<p>Your Skylings student code is</p><p style="font-size:28px;font-weight:600;letter-spacing:4px">${code}</p><p>It works once, for 10 minutes. If you didn't ask for it, you can ignore this email.</p>`,
    });
    if (!sent.id) throw new Error("no id");
    await s.tx
      .insert(studentEmailCodes)
      .values({ userId: s.userId, ...row })
      .onConflictDoUpdate({ target: studentEmailCodes.userId, set: row });
    return { ok: true, id: sent.id };
  } catch (e) {
    return { ok: false, reason: "failed", why: e instanceof Error ? e.message.slice(0, 220) : undefined };
  }
}

export type StudentConfirmResult = { ok: true } | { ok: false; reason: "wrong" | "expired" | "none" | "locked" | "too_many" };

/** Checks the code: each try counts, the fifth wrong one removes it, a right one is deleted (works once) and sets the verified date. */
export async function confirmStudentCode(s: UserScope, code: string, now = Date.now()): Promise<StudentConfirmResult> {
  if (!(await rateLimit(s.tx as unknown as Database, `student-email:try:user:${s.userId}`, STUDENT_TRIES_PER_DAY, 86400)).allowed) {
    return { ok: false, reason: "too_many" };
  }
  const typed = code.replace(/\s/g, "");
  const gone = () => s.tx.delete(studentEmailCodes).where(eq(studentEmailCodes.userId, s.userId));
  const [c] = await s.tx
    .update(studentEmailCodes)
    .set({ attempts: sql`${studentEmailCodes.attempts} + 1` })
    .where(eq(studentEmailCodes.userId, s.userId))
    .returning();
  if (!c) return { ok: false, reason: "none" };
  if (c.expiresAt.getTime() < now) {
    await gone();
    return { ok: false, reason: "expired" };
  }
  if (c.attempts > STUDENT_MAX_ATTEMPTS) {
    await gone();
    return { ok: false, reason: "locked" };
  }
  if (!(/^\d{6}$/.test(typed) && same(codeHash(s.userId, typed), c.codeHash))) {
    if (c.attempts >= STUDENT_MAX_ATTEMPTS) {
      await gone();
      return { ok: false, reason: "locked" };
    }
    return { ok: false, reason: "wrong" };
  }
  const taken = await s.tx
    .delete(studentEmailCodes)
    .where(and(eq(studentEmailCodes.userId, s.userId), eq(studentEmailCodes.codeHash, c.codeHash)))
    .returning({ id: studentEmailCodes.userId });
  if (!taken.length) return { ok: false, reason: "none" };
  await s.tx
    .update(users)
    .set({ studentEmailVerifiedAt: new Date(now), studentEmailDomain: c.school })
    .where(eq(users.id, s.userId));
  return { ok: true };
}

/** True while the school email was confirmed within the last year. */
export async function isVerifiedStudent(s: UserScope, now = Date.now()): Promise<boolean> {
  const [u] = await s.tx.select({ at: users.studentEmailVerifiedAt }).from(users).where(eq(users.id, s.userId));
  return !!u?.at && now - u.at.getTime() < STUDENT_CHECK_MS;
}
