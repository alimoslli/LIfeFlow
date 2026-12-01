import { describe, expect, it } from "vitest";
import { PERCH_HOME, clean, cloudId, next, perchUrl, stepLine } from "../../scripts/perch-report.mjs";

describe("what a chat tells the owner's Perch (owner's yes, 2026-12-01)", () => {
  it("sends a file's name, a command's own description or a fixed phrase, never a path, a command or a message", () => {
    expect(stepLine("Read", { file_path: "/workspace/LIfeFlow/src/server/auth/session.ts" })).toBe("Reading session.ts");
    expect(stepLine("Write", { file_path: "/workspace/LIfeFlow/.env.local", content: "OPENAI_API_KEY=sk-x" })).toBe("Changing .env.local");
    expect(stepLine("Bash", { command: "curl -H 'Authorization: Bearer sk-secret' https://x", description: "Run the unit tests" })).toBe("Run the unit tests");
    expect(stepLine("Bash", { command: "rm -rf /tmp/x && echo sk-secret" })).toBe("Running a command");
    expect(stepLine("WebSearch", { query: "my private question" })).toBe("Looking something up");
    expect(stepLine("Agent", { description: "Review the money change", prompt: "secret details" })).toBe("Sent a helper");
    expect(stepLine("mcp__Gmail__send_message", { body: "private words" })).toBe("Using Gmail");
    expect(stepLine("SomethingNew", { text: "private words" })).toBe("Working");
  });

  it("cleans a description of links, emails, keys and long numbers, and keeps it short", () => {
    const line = clean("Email bob@example.com the link https://a.test/x?token=1 with key lfq_abcdefgh1234 and card 4111111111111111 " + "x".repeat(200));
    expect(line).not.toMatch(/example\.com|a\.test|abcdefgh|4111/);
    expect(line.length).toBeLessThanOrEqual(80);
  });

  it("a cloud chat opened before PERCH_URL was set still reports to the owner's Perch; elsewhere it needs PERCH_URL", () => {
    expect(perchUrl({ CLAUDE_CODE_REMOTE: "true" })).toBe(PERCH_HOME);
    expect(perchUrl({ PERCH_URL: "https://other.test/" })).toBe("https://other.test");
    expect(perchUrl({})).toBeNull();
    expect(perchUrl({ PERCH_URL: "http://plain.test" })).toBeNull();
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
    expect([r.send, r.notes.line]).toEqual([true, "Changing c.ts"]);

    r = next(r.notes, { hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: { description: "x" } }, t + 17_000);
    expect([r.send, r.notes.helpers]).toEqual([true, 1]);
    r = next(r.notes, { hook_event_name: "SubagentStop" }, t + 18_000);
    expect([r.send, r.notes.helpers]).toEqual([true, 0]);

    const done = { hook_event_name: "PostToolUse", tool_name: "TaskUpdate", tool_input: { taskId: "3", status: "completed" } };
    r = next(r.notes, done, t + 19_000);
    expect([r.send, r.notes.eggs]).toEqual([true, 1]);
    r = next(r.notes, done, t + 19_500);
    expect([r.send, r.notes.eggs]).toEqual([false, 1]);

    r = next(r.notes, { hook_event_name: "Notification", message: "Claude needs your permission to use Bash" }, t + 20_000);
    expect([r.send, r.notes.state]).toEqual([true, "needs"]);
    r = next(r.notes, { hook_event_name: "Notification", message: "Claude is waiting for your input" }, t + 21_000);
    expect(r.send).toBe(false);

    r = next(r.notes, { hook_event_name: "Stop" }, t + 22_000);
    expect([r.send, r.notes.state, r.notes.eggs]).toEqual([true, "done", 1]);
  });
});
