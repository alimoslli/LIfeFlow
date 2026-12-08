import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Settings › Notifications "Widget on this phone" (COO, 2026-12-08): inside the iPhone app the card says how to add the widget, never
// "once you are in the app"; on the web it keeps saying the widget comes with the iPhone app.
const src = readFileSync("src/app/(app)/settings/notifications/widget-card.tsx", "utf8");

describe("widget card words", () => {
  it("tells someone in the app how to add the widget", () => {
    expect(src).toContain("press and hold an empty spot on your Home Screen, tap +, then find Skylings");
    expect(src).toContain('data-state="shell"');
    expect(src).toContain("inShellApp()");
  });
  it("keeps the web line for browsers", () => {
    expect(src).toContain("comes with the iPhone app");
  });
  it("never names the old app or the assistant", () => {
    expect(src).not.toMatch(/LifeFlow|assistant|Jarvis/);
  });
});
