import { describe, expect, it } from "vitest";
import { addKindFor } from "@/components/shell/add-slot";
import { orderedKinds } from "@/components/shell/add-sheet";
import { ADDED_KINDS, landedWords } from "@/lib/added";

describe("the add control", () => {
  it("shows on adding pages only (owner's picture v7-1)", () => {
    for (const p of ["/", "/tasks", "/calendar", "/plan", "/goals", "/finances/bills", "/finances/transactions", "/school", "/school/courses/x", "/work"])
      expect(addKindFor(p), p).not.toBeNull();
    // Money's first screen is for looking; the chat, Updates and Settings never get it
    for (const p of ["/money", "/jarvis", "/jarvis/profile", "/inbox", "/settings", "/settings/profile", "/finances/accounts", "/notes"])
      expect(addKindFor(p), p).toBeNull();
  });

  it("puts the page's own kind first and loses no kind", () => {
    const all = ["assignment", "bill", "course", "event", "goal", "milestone", "shift", "spend", "todo"];
    for (const [page, first] of [
      ["todo", "todo"],
      ["event", "event"],
      ["goal", "goal"],
      ["bill", "bill"],
      ["spend", "spend"],
      ["school", "course"],
      ["shift", "shift"],
    ] as const) {
      const k = orderedKinds(page);
      expect(k[0]).toBe(first);
      expect([...k].sort()).toEqual(all);
    }
    expect(orderedKinds("goal", { milestonesFirst: true })[0]).toBe("milestone");
    expect(orderedKinds("today")[0]).toBe("todo");
  });

  it("holds the money kinds back behind the Money lock", () => {
    const k = orderedKinds("spend", { locked: true });
    expect(k).not.toContain("spend");
    expect(k).not.toContain("bill");
    expect(k).toContain("goal");
  });
});

describe("the landed line", () => {
  it("is the skyling's own first-person words for every kind, no raw ids, one line", () => {
    expect(landedWords({ kind: "shift", id: "x", title: "A shift" })).toBe("I added your shift.");
    for (const kind of ADDED_KINDS.filter((k) => k !== "shift")) {
      const t = landedWords({ kind, id: "00000000-0000-4000-8000-000000000000", title: "Lab report" });
      expect(t).toMatch(/^I put "Lab report" on your /);
      expect(t).not.toMatch(/assistant|companion|jarvis|undo/i);
    }
  });
  it("cuts a long title", () => {
    const t = landedWords({ kind: "task", id: "x", title: "x".repeat(200) });
    expect(t.length).toBeLessThan(90);
  });
});
