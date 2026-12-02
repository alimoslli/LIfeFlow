import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createPanelDrag, DRAG_SLOP_PX } from "@/components/desktop/panel-drag";
import { macAppDownloadUrl, MAC_APP_PLACEHOLDER, macShowLink } from "@/lib/mac-app";
import { OLDER_APP, withFallbacks } from "@/components/desktop/bridge";

const calm = createRequire(import.meta.url)(path.resolve(import.meta.dirname, "../../desktop/src/calm.cjs")) as {
  parseShowLink: (raw: string) => Record<string, boolean> | null;
};

function harness() {
  const moves: [number, number][] = [];
  const frames: (() => void)[] = [];
  const grabs: boolean[] = [];
  let ended = 0;
  const drag = createPanelDrag({
    moveBy: (dx, dy) => moves.push([dx, dy]),
    end: () => ended++,
    frame: (run) => frames.push(run),
    onGrab: (on) => grabs.push(on),
  });
  return { drag, moves, frames, grabs, ended: () => ended, flush: () => frames.splice(0).forEach((f) => f()) };
}

describe("dragging the box by its frame", () => {
  it("a press that never moves is not a drag (no window move, no grab cursor)", () => {
    const h = harness();
    h.drag.down(100, 100);
    h.drag.move(100 + DRAG_SLOP_PX - 1, 100);
    h.drag.up();
    h.flush();
    expect(h.moves).toEqual([]);
    expect(h.grabs).toEqual([]);
    expect(h.ended()).toBe(0);
  });

  it("a press and drag moves the window by exactly what the pointer moved, once a frame, then lands it", () => {
    const h = harness();
    h.drag.down(100, 100);
    h.drag.move(110, 104); // past the slop: grabbing
    h.drag.move(120, 108);
    h.drag.move(130, 112); // three moves in one frame are one window move
    expect(h.frames).toHaveLength(1);
    h.flush();
    expect(h.moves).toEqual([[30, 12]]);
    h.drag.move(125, 112);
    h.drag.up(); // the last move is not lost
    expect(h.moves).toEqual([
      [30, 12],
      [-5, 0],
    ]);
    expect(h.grabs).toEqual([true, false]);
    expect(h.ended()).toBe(1);
  });

  it("moving the pointer with no press does nothing (a hover moves nothing)", () => {
    const h = harness();
    h.drag.move(10, 10);
    h.drag.move(500, 500);
    h.flush();
    expect(h.moves).toEqual([]);
    expect(h.drag.active).toBe(false);
  });
});

describe("the On your Mac door", () => {
  it("builds exact show links, and the shell reads every one of them back the way it was meant", () => {
    expect(macShowLink({ skyling: true, box: true })).toBe("lifeflow://show?skyling=1&box=1");
    expect(macShowLink({ top: false })).toBe("lifeflow://show?top=0");
    for (const choice of [{ skyling: true }, { skyling: false }, { box: true }, { box: false }, { top: true }, { top: false }] as const) {
      const got = calm.parseShowLink(macShowLink(choice));
      expect(got).not.toBeNull();
      expect(Object.values(got!)).toEqual([Object.values(choice)[0]]);
    }
  });

  it("the download address is the placeholder until an https address is set", () => {
    expect(macAppDownloadUrl(undefined)).toBe(MAC_APP_PLACEHOLDER);
    expect(macAppDownloadUrl("javascript:alert(1)")).toBe(MAC_APP_PLACEHOLDER);
    expect(macAppDownloadUrl("http://example.com/a.zip")).toBe(MAC_APP_PLACEHOLDER);
    expect(macAppDownloadUrl("https://example.com/LifeFlow.zip")).toBe("https://example.com/LifeFlow.zip");
  });
});

describe("an older copy of the app", () => {
  it("still gets harmless fallbacks for every call the box makes (it adds no new bridge call)", () => {
    const b = withFallbacks({});
    for (const k of Object.keys(OLDER_APP)) expect(typeof (b as unknown as Record<string, unknown>)[k]).toBe("function");
    const spy = vi.fn();
    expect(() => {
      b.moveBy(1, 1);
      b.dragEnd();
      b.hide();
      spy();
    }).not.toThrow();
  });
});
