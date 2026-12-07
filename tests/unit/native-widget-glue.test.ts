import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");
const code = (p: string) =>
  read(p)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/.*$/gm, "");

describe("the page's side of the widget", () => {
  const glue = code("src/lib/native-widget.ts");
  it("gives the plugin the key with the page's own address, and never keeps the key in the page", () => {
    expect(glue).toContain("setKey({ key: body.key, host: window.location.origin })");
    expect(glue).not.toMatch(/localStorage\.setItem\([^)]*body\.key/);
    expect(glue).not.toMatch(/sessionStorage/);
    expect(glue).not.toMatch(/https?:\/\/[a-z0-9-]+\.[a-z]/i); // no host written in code
    // only the time the key was made is kept
    expect(glue).toContain("localStorage.setItem(KEY_AT, String(Date.now()))");
  });
  it("hands over the day as the server's own text, and the pictures with a manifest", () => {
    expect(glue).toContain("setDay({ json: text })");
    expect(glue).toContain("setFrames({ manifest: set.manifest, files: set.files })");
  });
  it("on sign-out removes the key on the server and the phone, and ends Live Activities", () => {
    const clear = glue.slice(glue.indexOf("export async function clearWidget"));
    expect(clear).toMatch(/"\/api\/native\/widget-key",\s*\{\s*method: "DELETE"/);
    expect(clear).toContain("stopLiveActivities()");
    expect(clear).toContain("p.clear()");
    expect(code("src/components/pwa/pwa-client.tsx")).toContain("await clearWidget()");
  });
  it("registers the Live Activity tokens with the server and starts only from the day's plain class or shift", () => {
    const live = code("src/lib/native-live.ts");
    expect(live).toContain('addListener("pushToStartToken"');
    expect(live).toContain('addListener("updateToken"');
    expect(live).toContain("/api/native/live-token");
    expect(live).toContain('i.kind === "class" || i.kind === "shift"');
  });
  it("draws the widget's pictures from the real engine, with the count bubbles hidden, and sends the face and every icon", () => {
    const render = code("src/lib/widget-render.tsx");
    expect(render).toContain("DayClock");
    expect(code("src/components/widget/clock-box.tsx")).toContain(".dc-badge,.dc-badge-t");
    expect(render).toContain('"face.png"');
    expect(render).toContain('"face-white.png"');
    expect(render).toContain("iconName(key, true)");
    expect(code("src/components/day-clock/engine.ts")).toContain("frozenNow");
  });
  it("has the Settings row, pixel icons only", () => {
    const card = code("src/app/(app)/settings/notifications/widget-card.tsx");
    expect(card).toContain("removeWidgetFromThisPhone");
    expect(card).not.toMatch(/lucide/);
    expect(code("src/app/(app)/settings/notifications/page.tsx")).toContain("Widget on this phone");
  });
});
