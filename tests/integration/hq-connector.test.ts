import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { GET as inboxGET } from "@/app/api/hq/inbox/route";
import { DELETE as mcpDELETE, GET as mcpGET, POST as mcpPOST } from "@/app/api/hq/mcp/[secret]/route";
import { closeDb, getDb } from "@/server/db/client";
import { withUser } from "@/server/db/with-user";
import { enforceRateLimit } from "@/server/http";
import {
  hqActivity,
  hqApprovals,
  hqChats,
  hqConnectorLinks,
  hqDuetNotes,
  hqKeys,
  hqMissions,
  hqRoomMessages,
  rateLimitBuckets,
  tasks,
} from "@/server/db/schema";
import { createApproval, createHqKey, createMission, updateMission } from "@/server/services/hq";
import { CONNECTOR_LIMITS, connectorStatus, createConnectorLink, revokeConnectorLink } from "@/server/services/hq-connector";
import { listDuetNotes } from "@/server/services/hq-home";
import { postAgentMessage, postOwnerMessage } from "@/server/services/hq-room";
import { card } from "../hq-fixtures";
import { makeUser } from "../helpers";

/*
 * The HQ connector (owner, 2026-12-01): one secret link for Claude Duet. Link made once and stored as a hash, a wrong or
 * revoked link told nothing, every use counted and logged without content, tools built from HQ's own records only, and the
 * one write landing in the COO's inbox as from Duet.
 */

afterAll(closeDb);
const db = () => getDb();
const owner = { kind: "owner" as const, email: "owner@test.local" };
let admin: { id: string; email: string };

beforeEach(async () => {
  const d = db();
  for (const t of [hqRoomMessages, hqActivity, hqApprovals, hqMissions, hqChats, hqKeys, hqDuetNotes, hqConnectorLinks, rateLimitBuckets]) await d.delete(t);
  const { user } = await makeUser("Connector Owner");
  admin = { id: user.id, email: user.email };
});

const url = (secret: string) => `https://lifeflow.test/api/hq/mcp/${secret}`;
const call = (secret: string, body: unknown, ip = "203.0.113.5") =>
  mcpPOST(new Request(url(secret), { method: "POST", headers: { "content-type": "application/json", "x-forwarded-for": ip }, body: JSON.stringify(body) }), {
    params: Promise.resolve({ secret }),
  });
const tool = async (secret: string, name: string, args: Record<string, unknown> = {}) => {
  const r = await call(secret, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } });
  expect(r.status).toBe(200);
  const j = (await r.json()) as { result: { content: { text: string }[]; isError?: boolean } };
  return { text: j.result.content[0].text, isError: !!j.result.isError };
};
const link = async () => (await createConnectorLink(db(), admin)).secret;

describe("the link", () => {
  it("is made once, only its hash is stored, and a new one revokes the old", async () => {
    expect(await connectorStatus(db())).toBeNull();
    const first = await link();
    expect(first).toMatch(/^lfc_[A-Za-z0-9_-]{43}$/);
    const rows = await db().select().from(hqConnectorLinks);
    expect(rows).toHaveLength(1);
    expect(JSON.stringify(rows)).not.toContain(first);
    expect(rows[0].tokenHash).toMatch(/^[0-9a-f]{64}$/);
    expect((await connectorStatus(db()))?.id).toBe(rows[0].id);

    const second = await link();
    expect(second).not.toBe(first);
    expect((await call(first, { jsonrpc: "2.0", id: 1, method: "ping" })).status).toBe(404);
    expect((await call(second, { jsonrpc: "2.0", id: 1, method: "ping" })).status).toBe(200);
    expect(await db().select().from(hqConnectorLinks)).toHaveLength(2);
  });

  it("revoking works, refuses when there is none, and both are logged without the secret", async () => {
    await expect(revokeConnectorLink(db(), admin)).rejects.toThrow(/no connector link/i);
    const s = await link();
    await revokeConnectorLink(db(), admin);
    expect(await connectorStatus(db())).toBeNull();
    expect((await call(s, { jsonrpc: "2.0", id: 1, method: "ping" })).status).toBe(404);
    const lines = (await db().select().from(hqActivity)).map((a) => a.text);
    expect(lines).toEqual(expect.arrayContaining(["Claude connector link created", "Claude connector link revoked"]));
    expect(lines.join("\n")).not.toContain(s);
  });
});

describe("the door", () => {
  it("answers a wrong, malformed and revoked link identically, with no detail", async () => {
    const good = await link();
    const wrong = `lfc_${"B".repeat(43)}`;
    const bodies = [];
    for (const s of [wrong, "lfc_short", `lfq_${"A".repeat(43)}`, good.slice(0, -1) + (good.endsWith("A") ? "B" : "A")]) {
      const r = await call(s, { jsonrpc: "2.0", id: 1, method: "tools/list" });
      expect(r.status).toBe(404);
      bodies.push(await r.text());
    }
    expect(new Set(bodies).size).toBe(1);
    expect(bodies[0]).toBe('{"error":"Not found."}');
    await revokeConnectorLink(db(), admin);
    const r = await call(good, { jsonrpc: "2.0", id: 1, method: "tools/list" });
    expect(r.status).toBe(404);
    expect(await r.text()).toBe(bodies[0]);
  });

  it("does the handshake, lists tools, and refuses GET and DELETE (nothing streams)", async () => {
    const s = await link();
    const init = await call(s, {
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude", version: "1" } },
    });
    expect(init.status).toBe(200);
    expect(init.headers.get("content-type")).toContain("application/json");
    expect(((await init.json()) as { result: { protocolVersion: string } }).result.protocolVersion).toBe("2025-06-18");
    const note = await call(s, { jsonrpc: "2.0", method: "notifications/initialized" });
    expect(note.status).toBe(202);
    const list = (await (await call(s, { jsonrpc: "2.0", id: 2, method: "tools/list" })).json()) as { result: { tools: unknown[] } };
    expect(list.result.tools).toHaveLength(6);
    expect((await mcpGET()).status).toBe(405);
    expect((await mcpDELETE()).status).toBe(405);
    const bad = await mcpPOST(new Request(url(s), { method: "POST", body: "{nope" }), { params: Promise.resolve({ secret: s }) });
    expect(bad.status).toBe(400);
  });

  it("limits a link per hour and a write more tightly", async () => {
    const s = await link();
    const ping = { jsonrpc: "2.0", id: 1, method: "ping" };
    const [row] = await db().select().from(hqConnectorLinks);
    // Fill the counter to just under the limit rather than making 120 calls.
    for (let i = 0; i < CONNECTOR_LIMITS.link - 1; i++) await enforceRateLimit(`hq-mcp:${row.id}`, CONNECTOR_LIMITS.link, 3600);
    expect((await call(s, ping)).status).toBe(200);
    expect((await call(s, ping)).status).toBe(429);

    await db().delete(rateLimitBuckets);
    for (let i = 0; i < CONNECTOR_LIMITS.writes; i++) expect((await tool(s, "add_note_for_coo", { text: `note ${i}`, source: "duet" })).isError).toBe(false);
    const over = await tool(s, "add_note_for_coo", { text: "one too many", source: "duet" });
    expect(over.isError).toBe(true);
    expect(over.text).toMatch(/too many/i);
  });

  it("refuses a batch, so a limit always counts one tool call per request", async () => {
    const s = await link();
    const r = await call(s, [
      { jsonrpc: "2.0", id: 1, method: "ping" },
      { jsonrpc: "2.0", id: 2, method: "ping" },
    ]);
    expect(r.status).toBe(400);
    expect(((await r.json()) as { error: { code: number } }).error.code).toBe(-32600);
  });

  it("lets only one live link exist, even for two clicks at once", async () => {
    const results = await Promise.allSettled([createConnectorLink(db(), admin), createConnectorLink(db(), admin), createConnectorLink(db(), admin)]);
    expect(results.every((x) => x.status === "fulfilled")).toBe(true);
    const rows = await db().select().from(hqConnectorLinks);
    expect(rows).toHaveLength(3);
    expect(rows.filter((x) => !x.revokedAt)).toHaveLength(1);
    await expect(
      db()
        .insert(hqConnectorLinks)
        .values({ tokenHash: "x".repeat(64), createdByEmail: "a@b.c" }),
    ).rejects.toThrow();
  });

  it("counts a well-shaped wrong link against its address, a badly shaped one against nothing", async () => {
    await link();
    await call("lfc_nope", { jsonrpc: "2.0", id: 1, method: "ping" });
    expect(await db().select().from(rateLimitBuckets)).toHaveLength(0);
    await call(`lfc_${"C".repeat(43)}`, { jsonrpc: "2.0", id: 1, method: "ping" }, "198.51.100.9");
    expect((await db().select().from(rateLimitBuckets)).map((b) => b.key)).toEqual(["hq-mcp-ip:198.51.100.9"]);
  });
});

describe("the tools", () => {
  it("what_needs_ali lists cards, open questions and chats waiting on him; says so plainly when there are none", async () => {
    const s = await link();
    expect((await tool(s, "what_needs_ali")).text).toBe("Nothing needs Ali right now: no cards, no open questions, no chat waiting on him.");
    await createApproval(db(), owner, await card({ role: "designer", kind: "design", title: "Make Goals one list" }), { notify: false });
    await postAgentMessage(db(), { role: "developer", keyName: "k" }, { text: "Do you want the old export kept?", level: "question" });
    const { text } = await tool(s, "what_needs_ali");
    expect(text).toContain("Cards waiting for Ali's yes (1)");
    expect(text).toContain("Product & Design: Make Goals one list. Why: Students could not find where to add a goal.");
    expect(text).toContain("Recommends: Yes.");
    expect(text).toContain("Questions from the team he hasn't answered (1)");
    expect(text).toContain("Engineering: Do you want the old export kept?");
  });

  it("departments gives Done / Now / Next for every department from missions only", async () => {
    const s = await link();
    const a = await createMission(db(), owner, { role: "developer", title: "Fix the sync crash" });
    await updateMission(db(), owner, a.id, { status: "doing", progress: "reproduced it" });
    const b = await createMission(db(), owner, { role: "developer", title: "Speed up Today" });
    const c = await createMission(db(), owner, { role: "developer", title: "Old cleanup" });
    await updateMission(db(), owner, c.id, { status: "done", result: "merged" });
    const { text } = await tool(s, "departments");
    const dev = text.split("\n").slice(text.split("\n").indexOf("Engineering"));
    expect(dev[1]).toBe("  Done (7 days): Old cleanup");
    expect(dev[2]).toBe("  Now: Fix the sync crash (reproduced it)");
    expect(dev[3]).toBe("  Next: Speed up Today");
    expect(b.title).toBe("Speed up Today");
    expect(text).toContain("Marketing & Growth\n  Done (7 days): nothing recorded\n  Now: nothing in progress\n  Next: nothing queued");
  });

  it("recent_room shows the room oldest first with who said it and what it was for", async () => {
    const s = await link();
    expect((await tool(s, "recent_room")).text).toBe("The room has no messages yet.");
    await postOwnerMessage(db(), { email: owner.email }, { text: "Morning all." });
    await postAgentMessage(db(), { role: "developer", keyName: "k" }, { text: "The sync crash is fixed and tested.", level: "done" });
    const lines = (await tool(s, "recent_room")).text.split("\n");
    expect(lines).toHaveLength(2);
    expect(lines[0]).toMatch(/^- .* UTC Ali: Morning all\.$/);
    expect(lines[1]).toMatch(/^- .* UTC Engineering \(done\): The sync crash is fixed and tested\.$/);
  });

  it("team_now says every department's state, never working without a record", async () => {
    const s = await link();
    const { text } = await tool(s, "team_now");
    expect(text).toContain("- COO: ");
    expect(text).toContain("- Engineering: ");
    expect(text).not.toMatch(/: working\./);
    expect(text).not.toContain("Busy right now");
  });

  it("duet_notes lists the notes with who said them and where they stand", async () => {
    const s = await link();
    expect((await tool(s, "duet_notes")).text).toBe("No notes yet.");
    await db().insert(hqDuetNotes).values({ said: "Make Today faster", source: "ali", status: "built" });
    expect((await tool(s, "duet_notes")).text).toMatch(/^- .* UTC Ali said \[built\]: Make Today faster$/);
  });

  it("never returns an app user's content, a key, or the link itself, and scrubs what looks like one", async () => {
    const s = await link();
    const { user } = await makeUser("Real Student");
    await withUser(user.id, (s) => s.tx.insert(tasks).values({ userId: user.id, title: "SECRET-STUDENT-TASK" }));
    const key = (await createHqKey(db(), admin, "Cloud environment")).token;
    await createMission(db(), owner, { role: "developer", title: "Look at stu.dent@school.edu and lfq_ABCDEFGHIJKLMNOPQRSTUVWXYZ012345 failing" });
    await postOwnerMessage(db(), { email: owner.email }, { text: "Call 5551234567890 about it." });
    const all: string[] = [];
    for (const n of ["what_needs_ali", "departments", "recent_room", "team_now", "duet_notes"]) all.push((await tool(s, n)).text);
    const joined = all.join("\n");
    for (const forbidden of [
      "SECRET-STUDENT-TASK",
      user.email,
      "stu.dent@school.edu",
      "lfq_ABCDEFGHIJKLMNOPQRSTUVWXYZ012345",
      key,
      s,
      "5551234567890",
      "token_hash",
    ]) {
      expect(joined).not.toContain(forbidden);
    }
    expect(joined).toContain("Look at");
  });

  it("logs every use as an activity line with no content; reads once per tool per five minutes", async () => {
    const s = await link();
    await tool(s, "what_needs_ali");
    await tool(s, "what_needs_ali");
    await tool(s, "duet_notes");
    await tool(s, "add_note_for_coo", { text: "PRIVATE WORDS about a plan", source: "duet", urgency: "high" });
    const lines = (await db().select().from(hqActivity).where(eq(hqActivity.kind, "connector"))).map((a) => a.text).sort();
    expect(lines).toEqual(["Claude left a note for the COO (high)", "Claude read HQ: duet_notes", "Claude read HQ: what_needs_ali"]);
    const everything = JSON.stringify(await db().select().from(hqActivity));
    expect(everything).not.toContain("PRIVATE WORDS");
    expect(everything).not.toContain(s);
  });
});

describe("add_note_for_coo", () => {
  it("lands in the COO's inbox as from Duet, with urgency, and in no other head's", async () => {
    const s = await link();
    const coo = (await createHqKey(db(), admin, "COO", "assistant")).token;
    const cto = (await createHqKey(db(), admin, "CTO", "developer")).token;
    const r = await tool(s, "add_note_for_coo", { text: "Ali said: make the waitlist page faster.", source: "ali", urgency: "high" });
    expect(r.isError).toBe(false);
    expect(r.text).toMatch(/^Saved \(note [0-9a-f-]{36}\)\. The COO will see it in its inbox as from Duet\. It is not Ali's yes\.$/);

    const read = async (key: string) =>
      (await (await inboxGET(new Request("https://lifeflow.test/api/hq/inbox", { headers: { authorization: `Bearer ${key}` } }))).json()) as {
        duetNotes?: { id: string; from: string; claims: string; urgency: string; said: string }[];
        duetNotesNote?: string;
      };
    const box = await read(coo);
    expect(box.duetNotes).toHaveLength(1);
    expect(box.duetNotes![0]).toMatchObject({
      from: "duet",
      claims: "Duet reports Ali said",
      urgency: "high",
      said: "Duet reports Ali said: Ali said: make the waitlist page faster.",
    });
    expect(box.duetNotesNote).toMatch(/never Ali's yes/);
    expect((await read(cto)).duetNotes).toBeUndefined();
    // Every place that shows it frames it as Duet reporting, never as his own words.
    expect((await tool(s, "duet_notes")).text).toMatch(/Duet reports Ali said \[passed\]: Duet reports Ali said: Ali said: make/);
    expect((await listDuetNotes(db(), 5))[0]).toMatchObject({ via: "connector", source: "ali" });

    // The notes list shows it as a note, still waiting; the COO marking it built takes it out of its inbox.
    const [row] = await db().select().from(hqDuetNotes);
    expect(row).toMatchObject({ via: "connector", status: "passed", urgency: "high", source: "ali" });
    await db().update(hqDuetNotes).set({ status: "built" }).where(eq(hqDuetNotes.id, row.id));
    expect((await read(coo)).duetNotes).toBeUndefined();
  });

  it("refuses bad input in plain words and saves nothing", async () => {
    const s = await link();
    for (const args of [
      { text: "x".repeat(401), source: "duet" },
      { text: "hi", source: "boss" },
      { text: "hi", source: "duet", urgency: "now" },
      { source: "duet" },
      { text: "   ", source: "duet" },
    ]) {
      const r = await tool(s, "add_note_for_coo", args);
      expect(r.isError).toBe(true);
    }
    expect(await db().select().from(hqDuetNotes)).toHaveLength(0);
  });

  it("stops at 30 unread notes so a loop can't fill the COO's inbox", async () => {
    const s = await link();
    await db()
      .insert(hqDuetNotes)
      .values(Array.from({ length: 30 }, (_, i) => ({ said: `n${i}`, source: "duet" as const, status: "passed" as const, via: "connector" as const })));
    const r = await tool(s, "add_note_for_coo", { text: "one more", source: "duet" });
    expect(r.isError).toBe(true);
    expect(r.text).toMatch(/plenty of your notes/);
  });
});
