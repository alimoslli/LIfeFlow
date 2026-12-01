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

module.exports = { clampToWorkArea, cornerOf };
