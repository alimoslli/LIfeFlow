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

module.exports = { clampToWorkArea, cornerOf, WIDGET_SIZES, WIDGET_RADIUS, overlaps, snap, settle };
