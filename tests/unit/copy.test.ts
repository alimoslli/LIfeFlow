import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const src = (p: string) => readFileSync(path.resolve(import.meta.dirname, "../../src", p), "utf8");
const EM_DASH = "—";

describe("copy that claims only what's true (audit A20)", () => {
  it("the empty chat is the skyling's catchphrase only, no stock assistant line (owner, 2026-11-10)", () => {
    const chat = src("components/jarvis/chat.tsx");
    expect(chat).toContain("Let&apos;s clear your sky.");
    expect(chat).not.toMatch(/take off your plate|I know your/);
  });

  it("setup never says it is connecting or reading anything it isn't", () => {
    // the demo day is gone (owner, 2026-11-09); setup only shows what the person really added (it happens on Today now)
    const setup = src("app/(app)/_today/setup-today.tsx");
    expect(setup).not.toMatch(/Connecting your|Reading your/);
  });
});

describe("copy leftovers (audit A21)", () => {
  it("the tour doesn't offer accents (they were removed) and has no em dash", () => {
    const file = src("components/motion/tour.tsx");
    const tour = file.slice(file.indexOf("const steps = "), file.indexOf("const PAD"));
    expect(tour).toContain("Make it yours");
    expect(tour).not.toMatch(/accent/i);
    expect(tour).not.toContain(EM_DASH);
  });

  it("share titles use the plain description, without an em dash", () => {
    for (const file of ["app/layout.tsx", "app/landing/page.tsx"]) {
      const text = src(file);
      expect(text, file).not.toContain(EM_DASH);
      expect(text, file).not.toMatch(/made simple/);
    }
    expect(src("app/layout.tsx").match(/title: "Skylings: a day planner for students with classes, shifts and money"/g)).toHaveLength(2);
  });
});
