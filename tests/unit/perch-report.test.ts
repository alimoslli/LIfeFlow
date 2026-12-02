import { describe, expect, it } from "vitest";
import { PERCH_HOME, chatTitle, notePlan, clean, cloudId, next, perchKey, perchUrl, projectName, stepLine } from "../../scripts/perch-report.mjs";

describe("what a chat tells the owner's Perch (owner's yes, 2026-12-01)", () => {
  it("says the kind of work, a command's own description or a helper's job, never a file name, a path, a command or a message", () => {
    expect(stepLine("Read", { file_path: "/workspace/LIfeFlow/src/server/auth/session.ts" })).toBe("Reading the code");
    expect(stepLine("Write", { file_path: "/workspace/LIfeFlow/.env.local", content: "OPENAI_API_KEY=sk-x" })).toBe("Writing code");
    expect(stepLine("Bash", { command: "curl -H 'Authorization: Bearer sk-secret' https://x", description: "Run the unit tests" })).toBe("Run the unit tests");
    expect(stepLine("Bash", { command: "rm -rf /tmp/x && echo sk-secret" })).toBe("Running a command");
    expect(stepLine("WebSearch", { query: "my private question" })).toBe("Researching online");
    expect(stepLine("Agent", { description: "Review the money change", prompt: "secret details" })).toBe("Sent a helper: Review the money change");
    expect(stepLine("mcp__Gmail__send_message", { body: "private words" })).toBe("Using Gmail");
    expect(stepLine("SomethingNew", { text: "private words" })).toBe("Working");
  });

  it("cleans a description of links, emails, keys and long numbers, and keeps it short", () => {
    const line = clean("Email bob@example.com the link https://a.test/x?token=1 with key lfq_abcdefgh1234 and card 4111111111111111 " + "x".repeat(200));
    expect(line).not.toMatch(/example\.com|a\.test|abcdefgh|4111/);
    expect(line.length).toBeLessThanOrEqual(80);
  });

  it("reports to the owner's Perch; in a cloud chat the key is added on the way out, elsewhere only with a key", () => {
    expect(perchUrl({})).toBe(PERCH_HOME);
    expect(perchUrl({ PERCH_URL: "https://other.test/" })).toBe("https://other.test");
    expect(perchUrl({ PERCH_URL: "http://plain.test" })).toBeNull();
    expect(perchKey({ CLAUDE_CODE_REMOTE: "true" }, () => "")).toBe("added-on-the-way-out");
    expect(
      perchKey({}, () => {
        throw new Error("no key file");
      }),
    ).toBeNull();
  });

  it("names the chat from its record (your name first, else Claude's) and reads nothing else", async () => {
    const { mkdtempSync, writeFileSync } = await import("node:fs");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");
    const f = join(mkdtempSync(join(tmpdir(), "perch-")), "chat.jsonl");
    writeFileSync(
      f,
      [
        JSON.stringify({ type: "user", message: { content: 'private title" words' } }),
        JSON.stringify({ type: "ai-title", aiTitle: "Fix the login page" }),
      ].join("\n"),
    );
    expect(await chatTitle(f)).toBe("Fix the login page");
    writeFileSync(f, [JSON.stringify({ type: "ai-title", aiTitle: "x" }), JSON.stringify({ type: "custom-title", customTitle: "LF COO" })].join("\n"));
    expect(await chatTitle(f)).toBe("LF COO");
  });

  it("reports under the cloud chat's own id", () => {
    expect(cloudId({ CLAUDE_CODE_REMOTE_SDK_URL: "https://api.anthropic.com/v1/code/sessions/cse_01AbCdEfGhIjKl" })).toBe("session_01AbCdEfGhIjKl");
    expect(cloudId({})).toBeNull();
  });

  it("starts on a new message, spaces out steps, counts a finished task once, follows helpers, and ends on done", () => {
    const t = 1_000_000;
    let r = next({}, { hook_event_name: "UserPromptSubmit", prompt: "my private message" }, t);
    expect([r.send, r.notes.state, r.notes.line]).toEqual([true, "working", "On it"]);
    expect(JSON.stringify(r.notes)).not.toContain("private");

    r = next(r.notes, { hook_event_name: "PreToolUse", tool_name: "Read", tool_input: { file_path: "/a/b.ts" } }, t + 1000);
    expect(r.send).toBe(false);
    r = next(r.notes, { hook_event_name: "PreToolUse", tool_name: "Edit", tool_input: { file_path: "/a/c.ts" } }, t + 16_000);
    expect([r.send, r.notes.line]).toEqual([true, "Writing code"]);

    r = next(r.notes, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { description: "x" } }, t + 17_000);
    expect([r.send, r.notes.helpers]).toEqual([true, 1]);
    r = next(r.notes, { hook_event_name: "SubagentStop" }, t + 18_000);
    expect([r.send, r.notes.helpers, r.notes.eggs]).toEqual([true, 0, 1]);

    const done = { hook_event_name: "PostToolUse", tool_name: "TaskUpdate", tool_input: { taskId: "3", status: "completed" } };
    r = next(r.notes, done, t + 19_000);
    expect([r.send, r.notes.eggs]).toEqual([true, 2]);
    r = next(r.notes, done, t + 19_500);
    expect([r.send, r.notes.eggs]).toEqual([false, 2]);

    r = next(r.notes, { hook_event_name: "Notification", message: "Claude needs your permission to use Bash" }, t + 20_000);
    expect([r.send, r.notes.state]).toEqual([true, "needs"]);
    r = next(r.notes, { hook_event_name: "Notification", message: "Claude is waiting for your input" }, t + 21_000);
    expect(r.send).toBe(false);

    r = next(r.notes, { hook_event_name: "Stop" }, t + 22_000);
    expect([r.send, r.notes.state, r.notes.eggs]).toEqual([true, "done", 2]);
    r = next(r.notes, { hook_event_name: "UserPromptSubmit" }, t + 23_000);
    expect(r.notes.eggs).toBe(2);
    r = next(r.notes, { hook_event_name: "UserPromptSubmit" }, t + 2 * 86_400_000);
    expect(r.notes.eggs).toBe(0);
  });
  it("names the task the chat is on and its helpers' jobs from its own plan", () => {
    const n: Record<string, unknown> = {};
    notePlan(n, "TaskCreate", { subject: "Fix the sign", activeForm: "Fixing the sign" });
    notePlan(n, "TaskUpdate", { taskId: "1", status: "in_progress" });
    expect(n.task).toBe("Fixing the sign");
    notePlan(n, "Agent", { description: "Check the build", prompt: "private words" });
    expect(n.queue).toEqual(["Check the build"]); // waits for SubagentStart to name the helper that took it
    notePlan(n, "TaskUpdate", { taskId: "1", status: "completed" });
    expect(n.task).toBe("");
  });

  it("counts each helper once, by its own id, however often it reports stopping", () => {
    let n: Record<string, unknown> = {};
    let t = 1_000_000;
    const step = (e: Record<string, unknown>) => (n = next(n, e, (t += 1000)).notes);
    step({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { description: "Research hooks" } });
    step({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { description: "Draw the nest" } });
    step({ hook_event_name: "SubagentStart", agent_id: "a1" });
    step({ hook_event_name: "SubagentStart", agent_id: "a2" });
    expect(n.helpers).toBe(2);
    for (let i = 0; i < 4; i++) step({ hook_event_name: "SubagentStop", agent_id: "a1" });
    expect([n.helpers, n.eggs]).toEqual([1, 1]);
    expect((n.finished as { text: string }[])[0].text).toBe("helper:Research hooks");
  });
});

describe("projectName", () => {
  it("names a chat with several repositories by its repositories, never by the folder that holds them", () => {
    const git = new Set(["/home/user/LIfeFlow/.git", "/home/user/everything-claude-code/.git", "/code/app/.git"]);
    const exists = (p: string) => git.has(p);
    const list = () => ["LIfeFlow", "everything-claude-code", ".claude", "notes"];
    expect(projectName("/home/user", exists, list)).toBe("LIfeFlow + everything-claude-code");
    expect(projectName("/code/app", exists, list)).toBe("app");
    expect(projectName("/Users/me/notes", exists, () => ["a.md"])).toBe("notes");
    expect(projectName(undefined)).toBe("");
  });
});
