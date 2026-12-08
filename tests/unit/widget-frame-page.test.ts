import { readFileSync } from "node:fs";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "@/proxy";
import { FACES, SIZES } from "@/lib/widget-frames";

const read = (p: string) => readFileSync(new URL(`../../${p}`, import.meta.url), "utf8");

describe("/widget-frame (the phone's own drawing of one frame)", () => {
  it("is session-only, outside the app shell, noindex and in no sitemap", () => {
    const layout = read("src/app/widget-frame/layout.tsx");
    expect(layout).toContain("await requireUser()");
    expect(layout).toContain("robots: { index: false, follow: false }");
    expect(read("src/app/widget-frame/layout.tsx")).not.toContain("AppShell");
    expect(read("src/app/sitemap.xml/route.ts")).not.toContain("widget-frame");
  });
  it("takes only a known face, size and moment, and draws the same box as the offscreen renderer", () => {
    const page = read("src/app/widget-frame/page.tsx");
    expect(page).toContain("FACES.includes(face)");
    expect(page).toContain("SIZES.includes(size)");
    expect(page).toContain("notFound()");
    expect(FACES).toEqual(["wheel", "line"]);
    expect(SIZES).toEqual(["small", "medium", "large"]);
    expect(read("src/app/widget-frame/picture.tsx")).toContain("ClockBox");
    expect(read("src/lib/widget-render.tsx")).toContain("ClockBox");
    expect(read("src/components/widget/clock-box.tsx")).toContain(".dc-badge,.dc-badge-t");
    expect(read("src/app/widget-frame/picture.tsx")).toContain("__widgetFrameReady = true");
  });
  it("signed out gets a redirect to sign-in and no picture; the page has no splash", () => {
    const r = proxy(
      new NextRequest("https://app.skylingsapp.com/widget-frame?face=wheel&size=small&at=2026-12-07T15:00:00Z", { headers: { host: "app.skylingsapp.com" } }),
    );
    expect(r.status).toBe(307);
    expect(r.headers.get("location")).toContain("/login");
    const withSession = proxy(
      new NextRequest("https://app.skylingsapp.com/widget-frame?face=wheel", { headers: { host: "app.skylingsapp.com", cookie: "bf_session=x" } }),
    );
    expect(withSession.headers.get("x-middleware-request-x-lf-landing")).toBe("1");
  });
  it("is asked for by the page glue only when the web view will not draw, with the contract's call shape", () => {
    const glue = read("src/lib/native-widget.ts");
    expect(glue).toMatch(/renderFrames\(\{\s*origin: window\.location\.origin,\s*frames: set\.native\s*\}\)/);
    const render = read("src/lib/widget-render.tsx");
    expect(render).toMatch(/path: `\/widget-frame\?face=\$\{face\}&size=\$\{size\}&at=\$\{encodeURIComponent\(at\)\}`/);
    expect(render).toContain("scale: FRAME_SCALE");
  });
});
