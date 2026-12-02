import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { BOX_ROWS, boxRows } from "@/lib/box-list";
import type { ClockItem } from "@/lib/day-clock";

const item = (over: Partial<ClockItem> & { id: string; title: string }): ClockItem => ({
  kind: "due",
  cat: "due",
  icon: "☑️",
  start: 600,
  end: null,
  allDay: false,
  href: "/tasks",
  source: "",
  subtitle: null,
  origin: "task",
  ref: over.id,
  ...over,
});

describe("the list under the closed wheel", () => {
  const stats = item({ id: "ev:stats", title: "Stats", kind: "block", cat: "class", origin: "event", ref: undefined, start: 840, end: 900 });
  const lab = item({ id: "t:lab", title: "Lab report", start: 1439 });
  const advisor = item({ id: "t:advisor", title: "Email advisor", allDay: true, start: 0 });
  const dentist = item({ id: "t:dentist", title: "Call the dentist", start: 700 });

  it("starts with the next thing (ticked only when it is a to-do), then up to two more due today in the order they are due", () => {
    const rows = boxRows([lab, stats, dentist, advisor], "ev:stats", "Next: Stats at 2:00 PM");
    expect(rows.map((r) => r.title)).toEqual(["Stats", "Email advisor", "Call the dentist"]);
    expect(rows[0]).toMatchObject({ isNext: true, tickable: false });
    expect(rows.slice(1).every((r) => r.tickable && !r.isNext)).toBe(true);
    expect(rows.length).toBe(BOX_ROWS);
  });

  it("a next thing that is a to-do is not listed twice, and gets its tick box", () => {
    const rows = boxRows([lab, dentist], "t:dentist", null);
    expect(rows.map((r) => r.id)).toEqual(["t:dentist", "t:lab"]);
    expect(rows[0]).toMatchObject({ isNext: true, tickable: true });
  });

  it("never lists what is done, what has no day, what is on another day, or more than three", () => {
    const done = item({ id: "t:done", title: "Done already", done: true });
    const someday = item({ id: "t:some", title: "Someday", someday: true });
    const tomorrow = item({ id: "t:tmrw", title: "Tomorrow's", start: 1440 + 600 });
    const many = [1, 2, 3, 4, 5].map((n) => item({ id: `t:${n}`, title: `Thing ${n}`, start: 100 + n }));
    const rows = boxRows([done, someday, tomorrow, ...many], null, null);
    expect(rows.map((r) => r.title)).toEqual(["Thing 1", "Thing 2", "Thing 3"]);
  });

  it("with nothing the clock holds, the app's own words for the next thing still show (no tick), and with nothing at all there are no rows", () => {
    expect(boxRows([], "gone", "Next: Calculus at 10:00 AM · Lab report due tonight")).toEqual([
      { id: "next", title: "Calculus at 10:00 AM", when: "", tickable: false, isNext: true, item: null },
    ]);
    expect(boxRows([], null, null)).toEqual([]);
  });

  it("says when in plain words", () => {
    const rows = boxRows([lab, advisor, stats], "ev:stats", null);
    expect(rows.map((r) => r.when)).toEqual(["2:00 PM", "Due today", "Due 11:59 PM"]);
  });
});

describe("the box is carried by the system, not by scripts", () => {
  const read = (p: string) => readFileSync(path.resolve(import.meta.dirname, "../..", p), "utf8");
  it("the box page and its component never ask the shell to move the window", () => {
    for (const file of ["src/components/desktop/desktop-clock.tsx", "src/app/desktop/box/page.tsx"]) {
      const src = read(file);
      expect(src).not.toMatch(/moveBy|dragEnd|usePanelDrag/);
    }
  });
  it("the frame is a native drag region and every control is no-drag", () => {
    const css = read("src/components/desktop/desktop.css");
    expect(css).toMatch(/\.lf-desk-drag,\s*\.lf-desk-edge\s*\{\s*-webkit-app-region:\s*drag;/);
    expect(css).toMatch(/\.lf-desk-window button,[^{]*\{\s*-webkit-app-region:\s*no-drag;/);
  });
  it("uses one spacing scale and one type scale (no stray pixel sizes in the box's own rules)", () => {
    const css = read("src/components/desktop/desktop.css");
    const box = css.slice(0, css.indexOf("/* The skyling's own life"));
    // every padding, margin, gap and font size in the box's rules is a token, 0, or a calc over tokens
    const bad = [...box.matchAll(/^\s*(padding|margin|gap|font-size)[a-z-]*:\s*([^;]+);/gm)]
      .filter(([, , v]) => /(^|[\s(])\d+(\.\d+)?px/.test(v))
      .map(([line]) => line.trim());
    expect(bad).toEqual([]);
  });
});
