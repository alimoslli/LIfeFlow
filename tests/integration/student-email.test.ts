import { sql } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db/client";
import { withUser } from "@/server/db/with-user";
import { confirmStudentCode, isVerifiedStudent, sendStudentCode, STUDENT_CODE_TTL_MS } from "@/server/services/student-email";
import { makeUser } from "../helpers";

afterAll(closeDb);
const cfg = { apiKey: "k", from: "x@test.local" };
const ok = async () => ({ id: "msg_1" });
const code = (c: string) => () => c;

describe("student email", () => {
  it("sends, confirms once, and sets the verified date and domain", async () => {
    const { user, run } = await makeUser();
    const sent = await run((s) => sendStudentCode(s, "Kid@Mail.ASU.edu", { config: cfg, send: ok, code: code("123456") }));
    expect(sent).toEqual({ ok: true, id: "msg_1" });
    expect(await run((s) => isVerifiedStudent(s))).toBe(false);
    expect(await run((s) => confirmStudentCode(s, "123456"))).toEqual({ ok: true });
    expect(await run((s) => isVerifiedStudent(s))).toBe(true);
    const [u] = (await getDb().execute(sql`select student_email_domain d from users where id = ${user.id}`)).rows as { d: string }[];
    expect(u.d).toBe("mail.asu.edu");
    // single use
    expect(await run((s) => confirmStudentCode(s, "123456"))).toMatchObject({ ok: false, reason: "none" });
    // the full address is never stored
    const rows = (await withUser(user.id, (s) => s.tx.execute(sql`select * from student_email_codes`))).rows;
    expect(JSON.stringify(rows)).not.toContain("kid");
  });

  it("refuses non-school addresses and sends nothing", async () => {
    const { run } = await makeUser();
    let called = false;
    const r = await run((s) => sendStudentCode(s, "a@gmail.com", { config: cfg, send: async () => ((called = true), { id: "x" }) }));
    expect(r).toMatchObject({ ok: false, reason: "not_school" });
    expect(called).toBe(false);
  });

  it("a failed resend keeps the earlier code; no provider id is not sent", async () => {
    const { run } = await makeUser();
    await run((s) => sendStudentCode(s, "a@asu.edu", { config: cfg, send: ok, code: code("111111") }));
    const bad = await run((s) => sendStudentCode(s, "a@asu.edu", { config: cfg, send: async () => ({ id: "" }), code: code("222222") }));
    expect(bad).toMatchObject({ ok: false, reason: "failed" });
    expect(await run((s) => confirmStudentCode(s, "222222"))).toMatchObject({ ok: false, reason: "wrong" });
    expect(await run((s) => confirmStudentCode(s, "111111"))).toEqual({ ok: true });
  });

  it("expires after 10 minutes", async () => {
    const { run } = await makeUser();
    const t = Date.now();
    await run((s) => sendStudentCode(s, "a@asu.edu", { config: cfg, send: ok, code: code("111111"), now: t }));
    expect(await run((s) => confirmStudentCode(s, "111111", t + STUDENT_CODE_TTL_MS + 1))).toMatchObject({ ok: false, reason: "expired" });
    expect(await run((s) => confirmStudentCode(s, "111111", t))).toMatchObject({ ok: false, reason: "none" });
  });

  it("the fifth wrong try removes the code", async () => {
    const { run } = await makeUser();
    await run((s) => sendStudentCode(s, "a@asu.edu", { config: cfg, send: ok, code: code("111111") }));
    for (let i = 0; i < 4; i++) expect(await run((s) => confirmStudentCode(s, "000000"))).toMatchObject({ reason: "wrong" });
    expect(await run((s) => confirmStudentCode(s, "000000"))).toMatchObject({ reason: "locked" });
    expect(await run((s) => confirmStudentCode(s, "111111"))).toMatchObject({ reason: "none" });
  });

  it("allows 3 sends an hour", async () => {
    const { run } = await makeUser();
    for (let i = 0; i < 3; i++) expect((await run((s) => sendStudentCode(s, "a@asu.edu", { config: cfg, send: ok }))).ok).toBe(true);
    expect(await run((s) => sendStudentCode(s, "a@asu.edu", { config: cfg, send: ok }))).toMatchObject({ ok: false, reason: "too_many" });
  });

  it("a check older than a year no longer counts", async () => {
    const { run } = await makeUser();
    await run((s) => sendStudentCode(s, "a@asu.edu", { config: cfg, send: ok, code: code("111111") }));
    await run((s) => confirmStudentCode(s, "111111"));
    expect(await run((s) => isVerifiedStudent(s, Date.now() + 366 * 86_400_000))).toBe(false);
  });

  it("another person can't see or use the code (RLS)", async () => {
    const a = await makeUser();
    const b = await makeUser();
    await a.run((s) => sendStudentCode(s, "a@asu.edu", { config: cfg, send: ok, code: code("111111") }));
    expect((await b.run((s) => s.tx.execute(sql`select * from student_email_codes`))).rows).toHaveLength(0);
    expect(await b.run((s) => confirmStudentCode(s, "111111"))).toMatchObject({ ok: false, reason: "none" });
    expect(await a.run((s) => confirmStudentCode(s, "111111"))).toEqual({ ok: true });
  });
});
