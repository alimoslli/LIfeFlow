import { and, eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { adminFor } from "@/server/auth/admin";
import { closeDb, getDb } from "@/server/db/client";
import { errorReports, notificationLog, users } from "@/server/db/schema";
import { acceptFromWaitlist } from "@/server/services/admin";
import { sendYoureInEmails, youreInEmail } from "@/server/services/youre-in";
import { makeUser } from "../helpers";

afterAll(closeDb);
const db = () => getDb();
const cfg = { apiKey: "k", from: "LifeFlow <hi@example.com>" };
const env = { APP_URL: "https://app.example.com/" };

async function waiting(name: string) {
  const { user } = await makeUser(name);
  await db().update(users).set({ access: "waiting" }).where(eq(users.id, user.id));
  return user;
}
async function admin() {
  const { user } = await makeUser("Owner");
  await db().update(users).set({ totpEnabledAt: new Date() }).where(eq(users.id, user.id));
  process.env.ADMIN_EMAILS = [process.env.ADMIN_EMAILS, user.email].filter(Boolean).join(",");
  return (await adminFor(db(), user.id))!;
}
type Msg = { to: string; subject: string; text: string; html: string };
function fake(fail = false) {
  const sent: Msg[] = [];
  return {
    sent,
    send: async (_c: unknown, m: Msg) => {
      if (fail) throw new Error("Email provider refused the message (HTTP 422).");
      sent.push(m);
      return { id: `re_${sent.length}` };
    },
  };
}

describe("the you're-in email", () => {
  it("is sent once to each person let in, with the right words and link, and not again on a retry", async () => {
    const a = await admin();
    const p = await waiting("Ana Lopez");
    const r = await acceptFromWaitlist(db(), a, [p.id], true);
    expect(r.acceptedIds).toEqual([p.id]);
    const f = fake();
    expect((await sendYoureInEmails(db(), r.acceptedIds, { send: f.send, config: cfg, env })).sent).toBe(1);
    expect((await sendYoureInEmails(db(), r.acceptedIds, { send: f.send, config: cfg, env })).sent).toBe(0);
    expect(f.sent).toHaveLength(1);
    expect(f.sent[0].to).toBe(p.email);
    expect(f.sent[0].subject).toBe("Your sky is ready");
    expect(f.sent[0].text).toContain("Hi Ana,");
    expect(f.sent[0].text).toContain("I'm Ray, your skyling");
    expect(f.sent[0].text).toContain("https://app.example.com/");
    expect(f.sent[0].text).toContain("Add to Home Screen");
    expect(f.sent[0].text + f.sent[0].html).not.toMatch(/assistant|companion|—/i);
    // accepting again changes nothing
    expect((await acceptFromWaitlist(db(), a, [p.id], true)).acceptedIds).toEqual([]);
  });

  it("skips admins, the demo account and age-locked accounts", async () => {
    const boss = await admin();
    const demo = await waiting("Demo");
    await db().update(users).set({ accountKind: "demo", access: "in" }).where(eq(users.id, demo.id));
    const locked = await waiting("Kid");
    await db()
      .update(users)
      .set({ access: "in", preferences: { ageBlockedAt: new Date().toISOString() } })
      .where(eq(users.id, locked.id));
    const f = fake();
    const r = await sendYoureInEmails(db(), [boss.id, demo.id, locked.id, crypto.randomUUID()], { send: f.send, config: cfg, env });
    expect(r.sent).toBe(0);
    expect(f.sent).toHaveLength(0);
  });

  it("a failed send never blocks the let-in, is reported, and can be sent later", async () => {
    const a = await admin();
    const p = await waiting("Bo");
    const r = await acceptFromWaitlist(db(), a, [p.id], true);
    expect(r.accepted).toBe(1);
    const bad = fake(true);
    expect((await sendYoureInEmails(db(), r.acceptedIds, { send: bad.send, config: cfg, env })).sent).toBe(0);
    const [u] = await db().select({ access: users.access }).from(users).where(eq(users.id, p.id));
    expect(u.access).toBe("in");
    const logged = await db()
      .select()
      .from(notificationLog)
      .where(and(eq(notificationLog.userId, p.id), eq(notificationLog.key, "youre-in")));
    expect(logged).toHaveLength(0);
    expect((await db().select().from(errorReports)).some((e) => e.route === "/admin/waitlist/youre-in")).toBe(true);
    expect((await sendYoureInEmails(db(), r.acceptedIds, { send: fake().send, config: cfg, env })).sent).toBe(1);
  });

  it("counts a send only when the provider gives an id", async () => {
    const a = await admin();
    const p = await waiting("Cy");
    const r = await acceptFromWaitlist(db(), a, [p.id], true);
    const noId = async () => ({ id: "" });
    expect((await sendYoureInEmails(db(), r.acceptedIds, { send: noId, config: cfg, env })).sent).toBe(0);
    expect((await sendYoureInEmails(db(), r.acceptedIds, { send: fake().send, config: cfg, env })).sent).toBe(1);
  });

  it("escapes the skyling's name and copes with no first name", () => {
    const m = youreInEmail({ firstName: "", skyling: "<b>Pip</b>", url: "https://x.test/" });
    expect(m.text).toContain("Hi,");
    expect(m.html).toContain("&lt;b&gt;Pip");
  });
});
