import { describe, expect, it } from "vitest";
import { HQ_ROLES } from "@/server/db/schema";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { deskPic, faceOf, ROOM_ICON, ROOM_TITLE } from "@/hq/ui/people";
import { COO, HEADS, headByKey, headOf, initialsOf } from "@/hq/ui/roster";

const lin = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => lin(parseInt(hex.slice(i, i + 2), 16)));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
const ratio = (a: string, b: string) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
};
const hue = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  if (d === 0) return 0;
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return (h * 60 + 360) % 360;
};

describe("HQ's roster (ONE-SCREEN.md: everyone at their desk)", () => {
  it("has the COO and the owner's 8 heads by the titles he chose", () => {
    expect(COO.title).toBe("COO");
    expect(HEADS.map((h) => h.title).sort()).toEqual(
      ["CFO", "Chief Design Officer", "CTO", "Quality & Security", "Chief AI Officer", "CMO", "Customer Feedback", "Head of Research"].sort(),
    );
    expect(HEADS.map((h) => h.title)).not.toContain("Chief Product Officer");
  });
  it("gives every department in HQ's records one head, and the room's titles and pictures come from it", () => {
    for (const role of HQ_ROLES) {
      expect(headOf(role).role).toBe(role);
      expect(ROOM_TITLE[role]).toBe(headOf(role).title);
      expect(ROOM_ICON[role]).toBe(headOf(role).icon);
    }
    const roles = [COO, ...HEADS].map((h) => h.role).filter(Boolean);
    expect(new Set(roles).size).toBe(roles.length);
    // The CFO is hired (owner, 2026-11-30): the finance department, with its own private line.
    expect(headByKey("cfo")?.role).toBe("finance");
    // Duet, the Chief of Staff, works in the Claude app: a desk, but no department, missions or chat.
    expect(headByKey("staff")?.role).toBeNull();
  });
  it("says what each one does in one plain line, with no report words", () => {
    for (const h of [COO, ...HEADS]) {
      for (const line of [h.job, ...h.team.map((m) => m.job)]) {
        expect(line.length, line).toBeLessThanOrEqual(70);
        expect(line, line).not.toMatch(/[:;•]|\b(PR|API|ADR|Jarvis|assistant|hq_|lfq_)\b/);
      }
      expect(h.name).toMatch(/^[A-Z][a-z]+ [A-Z][a-z]+$/);
      expect(initialsOf(h.name)).toMatch(/^[A-Z]{2}$/);
    }
    const keys = [COO, ...HEADS].map((h) => h.key);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("draws each head in a clearly different colour, never green, over 3:1 on the night sky", () => {
    const fills = HEADS.map((h) => h.fill.toLowerCase());
    expect(new Set(fills).size).toBe(fills.length);
    for (const f of [COO.fill, ...fills]) {
      expect(ratio(f, "#1a3060"), f).toBeGreaterThanOrEqual(3);
      const h = hue(f);
      expect(h > 75 && h < 165, `${f} reads as green`).toBe(false);
    }
  });
});

describe("the office's pictures (ONE-SCREEN.md)", () => {
  it("has a working and an off desk and a face for everyone, the owner included", () => {
    const pics = ["you", ...[COO, ...HEADS].map((h) => h.pic)];
    expect(new Set(pics).size).toBe(pics.length);
    for (const pic of pics) {
      for (const state of [true, false]) expect(existsSync(join("public", deskPic(pic, state))), `${pic} ${state}`).toBe(true);
      expect(existsSync(join("public", "hq", "people", `${pic}.webp`)), pic).toBe(true);
    }
    for (const role of HQ_ROLES) expect(existsSync(join("public", faceOf(role)!)), role).toBe(true);
    expect(faceOf("owner")).toBe("/hq/people/you.webp");
    expect(faceOf("system")).toBeNull();
  });
  it("finds a head by its key, and nothing else", () => {
    expect(headByKey("cto")?.role).toBe("developer");
    expect(headByKey("cfo")?.role).toBe("finance");
    expect(headByKey("../x")).toBeNull();
    expect(initialsOf("Maya Lin")).toBe("ML");
  });
});
