"use strict";

/**
 * Keeps a window inside the usable part of a display (the work area: never under the menu bar or the Dock). `displays` are
 * Electron's work areas. Pure, so it is tested without a screen.
 */
function clampToWorkArea(bounds, workAreas) {
  if (!workAreas.length) return bounds;
  // the display the window mostly sits on; the first when it is on none
  let best = workAreas[0];
  let bestOverlap = -1;
  for (const w of workAreas) {
    const ox = Math.max(0, Math.min(bounds.x + bounds.width, w.x + w.width) - Math.max(bounds.x, w.x));
    const oy = Math.max(0, Math.min(bounds.y + bounds.height, w.y + w.height) - Math.max(bounds.y, w.y));
    if (ox * oy > bestOverlap) {
      bestOverlap = ox * oy;
      best = w;
    }
  }
  const width = Math.min(bounds.width, best.width);
  const height = Math.min(bounds.height, best.height);
  const x = Math.min(Math.max(bounds.x, best.x), best.x + best.width - width);
  const y = Math.min(Math.max(bounds.y, best.y), best.y + best.height - height);
  return { x, y, width, height };
}

/** Where a window first appears: a corner of the work area, with a margin. */
function cornerOf(workArea, size, corner, margin = 16) {
  const right = corner.includes("right");
  const bottom = corner.includes("bottom");
  return {
    x: right ? workArea.x + workArea.width - size.width - margin : workArea.x + margin,
    y: bottom ? workArea.y + workArea.height - size.height - margin : workArea.y + margin,
    width: size.width,
    height: size.height,
  };
}

/** macOS widget sizes in points: small, medium (the long one) and large (the big square one). */
const WIDGET_SIZES = {
  small: { width: 170, height: 170 },
  medium: { width: 364, height: 170 },
  large: { width: 364, height: 382 },
};

/** The one corner radius of every widget window and the skyling's bubble, in points (the page clips to it: src/components/desktop/desktop.css --lf-widget-r). */
const WIDGET_RADIUS = 20;

const overlaps = (a, b, gap = 0) => a.x < b.x + b.width + gap && b.x < a.x + a.width + gap && a.y < b.y + b.height + gap && b.y < a.y + a.height + gap;

/** A tidy grid: positions land on multiples of `grid` from the work area's corner, and a window near an edge sits exactly `edge` from it. */
function snap(rect, workArea, { grid = 8, edge = 16, pull = 28 } = {}) {
  const near = (v, lo, hi, size) => {
    if (Math.abs(v - (lo + edge)) <= pull) return lo + edge;
    if (Math.abs(v + size - (hi - edge)) <= pull) return hi - edge - size;
    return lo + Math.round((v - lo) / grid) * grid;
  };
  return {
    ...rect,
    x: near(rect.x, workArea.x, workArea.x + workArea.width, rect.width),
    y: near(rect.y, workArea.y, workArea.y + workArea.height, rect.height),
  };
}

/**
 * Moves `rect` the shortest way to a spot that overlaps none of `others` (with `gap` between), inside the work area.
 * Tries the four sides of every other window; keeps the original spot when it is already free or nothing is free.
 */
function settle(rect, others, workArea, gap = 12) {
  const inside = (r) => clampToWorkArea(r, [workArea]);
  const start = inside(rect);
  const free = (r) => !others.some((o) => overlaps(r, o, gap));
  if (free(start)) return start;
  const candidates = [];
  for (const o of others) {
    for (const r of [
      { ...start, x: o.x + o.width + gap },
      { ...start, x: o.x - start.width - gap },
      { ...start, y: o.y + o.height + gap },
      { ...start, y: o.y - start.height - gap },
    ])
      candidates.push(inside(r));
  }
  const ok = candidates.filter(free).sort((a, b) => Math.hypot(a.x - rect.x, a.y - rect.y) - Math.hypot(b.x - rect.x, b.y - rect.y));
  if (ok[0]) return ok[0];
  // nothing is wholly free (a small screen): the spot that covers the others least, never the one on top of them
  const covered = (r) =>
    others.reduce(
      (n, o) =>
        n +
        Math.max(0, Math.min(r.x + r.width, o.x + o.width) - Math.max(r.x, o.x)) * Math.max(0, Math.min(r.y + r.height, o.y + o.height) - Math.max(r.y, o.y)),
      0,
    );
  return [start, ...candidates].sort((a, b) => covered(a) - covered(b) || Math.hypot(a.x - rect.x, a.y - rect.y) - Math.hypot(b.x - rect.x, b.y - rect.y))[0];
}

/**
 * Where the skyling stands in its window and which way its bubble opens (owner, 2026-12-02): the character is a 124 pt box 12 pt in from a
 * corner of its window; on the left half of the screen it stands at the window's left and the bubble opens to its right, on the right half the
 * mirror; in the upper half it stands at the top and the bubble opens below it, in the lower half the mirror. It is decided from where the character
 * is (its centre) against the centre of the work area it is on, so flipping it (which keeps the character exactly where it was) can never flip it back.
 */
const SKYLING_CHAR = 124;
const SKYLING_MARGIN = 12;
const ORIENT_DEFAULT = Object.freeze({ side: "right", vertical: "up" });

const skylingFootprint = (b, o = ORIENT_DEFAULT) => ({
  x: o.side === "left" ? b.x + SKYLING_MARGIN : b.x + b.width - SKYLING_CHAR - SKYLING_MARGIN,
  y: o.vertical === "down" ? b.y + SKYLING_MARGIN : b.y + b.height - SKYLING_CHAR - SKYLING_MARGIN,
  width: SKYLING_CHAR,
  height: SKYLING_CHAR,
});

/** The window that puts the character's box exactly at `fp` for this orientation. */
const skylingWindow = (fp, o, size) => ({
  width: size.width,
  height: size.height,
  x: o.side === "left" ? fp.x - SKYLING_MARGIN : fp.x + fp.width + SKYLING_MARGIN - size.width,
  y: o.vertical === "down" ? fp.y - SKYLING_MARGIN : fp.y + fp.height + SKYLING_MARGIN - size.height,
});

const orientFor = (fp, area) => ({
  side: fp.x + fp.width / 2 < area.x + area.width / 2 ? "left" : "right",
  vertical: fp.y + fp.height / 2 < area.y + area.height / 2 ? "down" : "up",
});

/**
 * Drops the skyling: its character box is kept inside the work area (12 pt from every edge, so it reaches every corner and the top), clear of the
 * other windows, then its orientation is decided and the window is put where that keeps the character exactly in place (and the whole window,
 * so the bubble, inside the work area). Pure.
 */
function placeSkyling(b, o, area, others, size) {
  const inner = { x: area.x + SKYLING_MARGIN, y: area.y + SKYLING_MARGIN, width: area.width - 2 * SKYLING_MARGIN, height: area.height - 2 * SKYLING_MARGIN };
  const fp = settle(clampToWorkArea(skylingFootprint(b, o), [inner]), others, inner);
  const next = orientFor(fp, area);
  const win = clampToWorkArea(skylingWindow(fp, next, size), [area]);
  return { bounds: win, orient: next, footprint: skylingFootprint(win, next) };
}

const rectInside = (r, a) => r.x >= a.x && r.y >= a.y && r.x + r.width <= a.x + a.width && r.y + r.height <= a.y + a.height;

/** True when the whole rectangle lies inside one connected display's work area. */
const insideSomeArea = (r, areas) => areas.some((a) => rectInside(r, a));

/** The work area `rect` mostly sits on; when it sits on none, the nearest one. */
function nearestArea(rect, areas) {
  let best = areas[0];
  let bestScore = -Infinity;
  for (const a of areas) {
    const ox = Math.min(rect.x + rect.width, a.x + a.width) - Math.max(rect.x, a.x);
    const oy = Math.min(rect.y + rect.height, a.y + a.height) - Math.max(rect.y, a.y);
    // overlapping: the bigger overlap wins; apart: the closer one (a negative score)
    const score = ox > 0 && oy > 0 ? ox * oy : -(Math.max(0, -ox) ** 2 + Math.max(0, -oy) ** 2) - 1;
    if (score > bestScore) {
      bestScore = score;
      best = a;
    }
  }
  return best;
}

/**
 * A step of the drag: the window `b` is moved by (dx, dy), but the character's box is kept wholly inside the work area it is on (it reaches every
 * corner; the bubble's room may hang off the screen). Pure; the window moves by exactly what the character may move.
 */
function carrySkyling(b, o, dx, dy, areas) {
  const want = { ...b, x: Math.round(b.x + dx), y: Math.round(b.y + dy) };
  if (!areas.length) return want;
  const fp = skylingFootprint(want, o);
  const area = nearestArea(fp, areas);
  const x = Math.min(Math.max(fp.x, area.x), area.x + area.width - fp.width);
  const y = Math.min(Math.max(fp.y, area.y), area.y + area.height - fp.height);
  return { ...want, x: want.x + (x - fp.x), y: want.y + (y - fp.y) };
}

/** The skyling's first place: the bottom right corner of the work area, character inside it, in the default orientation. */
function defaultSkylingPlace(area, size, others = []) {
  return placeSkyling(cornerOf(area, size, "bottom-right"), ORIENT_DEFAULT, area, others, size);
}

module.exports = {
  rectInside,
  insideSomeArea,
  nearestArea,
  carrySkyling,
  defaultSkylingPlace,
  ORIENT_DEFAULT,
  SKYLING_CHAR,
  SKYLING_MARGIN,
  skylingFootprint,
  skylingWindow,
  orientFor,
  placeSkyling,
  clampToWorkArea,
  cornerOf,
  WIDGET_SIZES,
  WIDGET_RADIUS,
  overlaps,
  snap,
  settle,
};
