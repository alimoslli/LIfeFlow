import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkVoice } from "@/server/hq/voice-check";
import { ACKS, ANSWERS, CONTROLS, KEY_ROLE, PUSH, ROOM, RULES, STANDING } from "@/server/hq/wording";

/**
 * Headquarters' own words (VOICE.md "Employee and manager, in every interaction"): his answers are "Go for it", "Not
 * yet" and "Change something", pushes are a person texting him. Never the form words below, in any system, push or
 * button string HQ's room adds.
 */
const BANNED = [/pending approval/i, /\bapprove\b/i, /\breject\b/i, /\bsubmit\b/i, /status:/i, /needs your yes/i];

/** Every string a wording entry can produce (functions are called with sample words). */
function strings(v: unknown): string[] {
  if (typeof v === "string") return [v];
  if (typeof v === "function") return [String(v("Maya", "the video", "tonight"))];
  if (v && typeof v === "object") return Object.values(v).flatMap(strings);
  return [];
}

const ALL = { ANSWERS, CONTROLS, ACKS, PUSH, ROOM, KEY_ROLE, RULES, STANDING };

/** String literals in a source file's code: "…", '…' and `…` (comments left out, template parts included). */
function literals(path: string): string[] {
  const src = readFileSync(path, "utf8")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/^\s*\/\/.*$/gm, "");
  return [...src.matchAll(/"((?:[^"\\\n]|\\.)*)"|'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`/g)].map((m) => m[1] ?? m[2] ?? m[3] ?? "");
}

const SOURCES = [
  "src/server/hq/wording.ts",
  "src/server/services/hq-room.ts",
  "src/app/api/hq/report/route.ts",
  "src/app/api/hq/inbox/route.ts",
  "src/server/services/hq-rules.ts",
  "src/server/services/hq-standing-yes.ts",
  "src/hq/ui/standing-dial.tsx",
  "src/hq/ui/room-feed.tsx",
];

describe("Headquarters wording", () => {
  it("never uses the form words in HQ's own strings", () => {
    const words = strings(ALL);
    expect(words.length).toBeGreaterThan(15);
    const bad = words.filter((w) => BANNED.some((b) => b.test(w)));
    expect(bad).toEqual([]);
  });

  it("never uses them in the room's source either", () => {
    const bad = SOURCES.flatMap((f) =>
      literals(f)
        .filter((l) => BANNED.some((b) => b.test(l)))
        .map((l) => `${f}: ${l}`),
    );
    expect(bad).toEqual([]);
  });

  it("the test itself catches them", () => {
    for (const w of ["1 pending approval", "Approve", "Reject", "Submit", "Status: done", "This needs your yes"])
      expect(BANNED.some((b) => b.test(w))).toBe(true);
    for (const w of ["Go for it", "Not yet", "Change something", "Approved by you on Monday"]) expect(BANNED.some((b) => b.test(w))).toBe(false);
  });

  it("answers and controls are his words", () => {
    expect(ANSWERS).toEqual({ yes: "Go for it", no: "Not yet", change: "Change something" });
    expect(CONTROLS.holdOne("Priya")).toBe("Hold on, Priya");
    expect(CONTROLS.stopTonight).toBe("Stop for tonight");
    expect(CONTROLS.pauseAll).toBe("Pause everything");
    expect(PUSH.needsYou("Maya", "the video")).toBe("Maya: one thing needs you tonight, the video.");
  });

  it("every line HQ says passes the voice check itself", () => {
    const failing = strings(ALL)
      .map((w) => ({ w, r: checkVoice(w) }))
      .filter((x) => !x.r.ok)
      .map((x) => `${x.w} (${x.r.reasons.map((r) => r.code).join(", ")})`);
    expect(failing).toEqual([]);
  });
});
