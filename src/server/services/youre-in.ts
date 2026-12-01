import { and, eq, inArray } from "drizzle-orm";
import { assistantProfile } from "@/lib/assistant";
import { adminEmails } from "../auth/admin";
import type { Database } from "../db/client";
import { notificationLog, users } from "../db/schema";
import { withUser } from "../db/with-user";
import { emailConfig, sendEmail, type EmailConfig } from "../integrations/email";
import { recordError } from "./error-reports";
import { notAgeLocked } from "./waitlist";

/**
 * The "you're in" email (owner's yes, 2026-12-01): one note to each person the owner lets in from the waitlist, because the
 * waitlist page promises "We'll email you the moment your sky is ready." Sent after the let-in has committed (the action runs it
 * in after()), so HQ is never held up and a failure never undoes an acceptance. Each person gets it once: a `notification_log` row
 * (key `youre-in`) is claimed before sending and released only if the send failed, so a retry sends to nobody twice.
 */
const KEY = "youre-in";

export type YoureInDeps = {
  send?: (cfg: EmailConfig, msg: Parameters<typeof sendEmail>[1]) => Promise<{ id: string }>;
  config?: EmailConfig | null;
  env?: Record<string, string | undefined>;
};

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function youreInEmail(p: { firstName: string; skyling: string; url: string }) {
  const subject = "Your sky is ready";
  const hi = p.firstName ? `Hi ${p.firstName},` : "Hi,";
  const tip = "On iPhone: open the link in Safari, tap Share, then Add to Home Screen.";
  const text = `${hi}\n\nYour spot came up. Your sky is ready.\n\nOpen LifeFlow: ${p.url}\n\nI'm ${p.skyling}, your skyling. See you inside.\n\n${tip}`;
  const html =
    `<p>${esc(hi)}</p><p>Your spot came up. Your sky is ready.</p>` +
    `<p><a href="${esc(p.url)}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#f5a623;color:#1b2a41;font-weight:600;text-decoration:none">Open LifeFlow</a></p>` +
    `<p>I'm ${esc(p.skyling)}, your skyling. See you inside.</p><p style="color:#555">${esc(tip)}</p>`;
  return { subject, text, html };
}

/** Never throws. Returns how many emails the provider accepted (with an id). */
export async function sendYoureInEmails(db: Database, ids: string[], deps: YoureInDeps = {}): Promise<{ sent: number }> {
  let sent = 0;
  try {
    const env = deps.env ?? process.env;
    const cfg = deps.config === undefined ? emailConfig(env) : deps.config;
    if (!cfg || !ids.length) return { sent };
    const url = `${(env.APP_URL?.trim() || "https://lifeflowweb.com").replace(/\/$/, "")}/`;
    const admins = adminEmails(env);
    const people = await db
      .select({ id: users.id, name: users.name, email: users.email, prefs: users.preferences, tz: users.timezone })
      .from(users)
      .where(and(inArray(users.id, [...new Set(ids)]), eq(users.accountKind, "standard"), eq(users.access, "in"), notAgeLocked()));
    for (const p of people) {
      if (admins.includes(p.email.trim().toLowerCase())) continue;
      try {
        const claimed = await withUser(p.id, async ({ tx }) => {
          const rows = await tx
            .insert(notificationLog)
            .values({ userId: p.id, key: KEY, title: "You're in" })
            .onConflictDoNothing()
            .returning({ id: notificationLog.id });
          return rows.length > 0;
        });
        if (!claimed) continue;
        try {
          const msg = youreInEmail({ firstName: p.name.trim().split(/\s+/)[0] ?? "", skyling: assistantProfile(p.prefs, p.tz).name, url });
          const r = await (deps.send ?? sendEmail)(cfg, { to: p.email, ...msg });
          if (!r?.id) throw new Error("The email provider gave no id.");
          sent++;
        } catch (e) {
          // Release the claim so a later try can send it; the failure is a scrubbed report, never a block.
          await withUser(p.id, async ({ tx }) => {
            await tx.delete(notificationLog).where(and(eq(notificationLog.userId, p.id), eq(notificationLog.key, KEY)));
          });
          throw e;
        }
      } catch (e) {
        await report(db, e);
      }
    }
  } catch (e) {
    await report(db, e);
  }
  return { sent };
}

async function report(db: Database, e: unknown) {
  try {
    await recordError(db, {
      source: "server",
      route: "/admin/waitlist/youre-in",
      message: `You're-in email failed: ${e instanceof Error ? e.message : "unknown"}`,
    });
  } catch {
    /* nothing more to do */
  }
}
