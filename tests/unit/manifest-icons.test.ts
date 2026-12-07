import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/hq-request", () => ({ onHqHost: async () => false }));

import manifest from "@/app/manifest";

const PUBLIC = path.resolve(__dirname, "../../public");

describe("web app manifest", () => {
  it("lists no screenshots (the old ones showed a retired design)", async () => {
    const m = await manifest();
    expect(m.screenshots).toBeUndefined();
    expect(existsSync(path.join(PUBLIC, "screenshots"))).toBe(false);
  });

  it("offers Today, the skyling and a to-do, and never asks to log spending (owner, 2026-12-07)", async () => {
    const m = await manifest();
    expect((m.shortcuts ?? []).map((s) => [s.name, s.url])).toEqual([
      ["Today", "/"],
      ["Ask your skyling", "/jarvis"],
      ["Add to-do", "/tasks?add=todo"],
    ]);
    expect(existsSync(path.join(PUBLIC, "icons/shortcut-spending.png"))).toBe(false);
    const palette = readFileSync(path.resolve(__dirname, "../../src/components/shell/command-palette.tsx"), "utf8");
    expect(palette).not.toMatch(/log spending|add=spending/i);
  });

  it("names no shortcut icon after an internal name, and every one exists at 96x96", async () => {
    const m = await manifest();
    const icons = (m.shortcuts ?? []).flatMap((s) => s.icons ?? []);
    expect(icons).toHaveLength(3);
    for (const i of icons) {
      expect(i.src.toLowerCase()).not.toContain("jarvis");
      expect(i.sizes).toBe("96x96");
      const file = path.join(PUBLIC, i.src);
      expect(existsSync(file), i.src).toBe(true);
      const meta = await sharp(file).metadata();
      expect([meta.width, meta.height], i.src).toEqual([96, 96]);
    }
  });
});
