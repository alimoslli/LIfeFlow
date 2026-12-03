"use strict";
const { SKYLING_CHAR, SKYLING_MARGIN, ORIENT_DEFAULT, skylingWindow, overlaps } = require("./geometry.cjs");

/**
 * Pointing (owner's yes, 2026-12-03). When the skyling's answer is about a place in the newest picture it was shown, the call asks to point: x and y
 * from 0 to 1 in THAT picture (the whole screen, or the circled part). Here a point is mapped to screen pixels with the picture's own frame and
 * dropped when it is outside the picture (never a guess); a ring is drawn there by the look's overlay (which takes no clicks) and the skyling glides
 * in a straight line from its home to just beside the spot, shows its pointing pose, stays up to six seconds and glides home. Calm: one ring at a
 * time, the window moves (no second character), nothing runs when nothing is pointed. Reduced motion: it appears at the spot and back with a fade.
 * The skyling's saved home place is never changed by a point (the window is marked `__pointing`, which windows.cjs reads), and the character is only
 * ever put wholly inside a display's usable area, so it cannot be lost off the screen.
 */
const HOLD_MS = 6000;
const GLIDE_MS = 400;
const STEP_MS = 16;
const FADE_MS = 160;
/** The character stands this far from the spot (the ring is 36 px across, so it is never covered). */
const GAP = 28;
/** A mapped point is kept this far inside the picture's edge, so a ring at the very edge is still whole. */
const EDGE = 6;
/** A point is only drawn on a picture taken in the last two minutes. */
const MAX_PICTURE_AGE_MS = 120_000;

const finite01 = (v) => typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1;

/** The frame of a picture: the display it shows (screen points) and the part of that display it covers, as fractions (the whole screen by default). */
function frameOf(bounds, rect = { x: 0, y: 0, width: 1, height: 1 }, at = Date.now()) {
  // `at`: when the picture was taken; a point is only drawn on a picture from the last two minutes
  return { bounds: { x: bounds.x, y: bounds.y, width: bounds.width, height: bounds.height }, rect: { ...rect }, at };
}
/** The frame of a circled part: its box in the full picture's pixels, over that picture's size. */
function cropFrame(bounds, rectPx, size) {
  return frameOf(bounds, { x: rectPx.x / size.width, y: rectPx.y / size.height, width: rectPx.width / size.width, height: rectPx.height / size.height });
}

/**
 * Screen position (points, global) of a point in a picture's own 0 to 1 frame; a crop's point goes back through the crop's box. Null for anything
 * outside the picture or not a number: it is dropped, never clamped into place. A mapped point at the very edge is kept just inside the display.
 */
function mapPoint(frame, p) {
  if (!frame || !p || !finite01(p.x) || !finite01(p.y)) return null;
  const { bounds: b, rect: r } = frame;
  const x = b.x + (r.x + p.x * r.width) * b.width;
  const y = b.y + (r.y + p.y * r.height) * b.height;
  return {
    x: Math.round(Math.min(Math.max(x, b.x + EDGE), b.x + b.width - EDGE)),
    y: Math.round(Math.min(Math.max(y, b.y + EDGE), b.y + b.height - EDGE)),
  };
}

/**
 * The box the character stands in: beside the spot (right, else left, below, above), wholly inside the usable area (12 pt in from its edges, as the
 * skyling is everywhere else) and clear of the other windows (the day box); the first place that satisfies both, else the first that is inside.
 */
function footprintBeside(spot, area, others = []) {
  const S = SKYLING_CHAR;
  const m = SKYLING_MARGIN;
  const inner = { x: area.x + m, y: area.y + m, width: area.width - 2 * m, height: area.height - 2 * m };
  const box = (x, y) => ({ x: Math.round(x), y: Math.round(y), width: S, height: S });
  const tries = [
    box(spot.x + GAP, spot.y - S / 2),
    box(spot.x - GAP - S, spot.y - S / 2),
    box(spot.x - S / 2, spot.y + GAP),
    box(spot.x - S / 2, spot.y - GAP - S),
  ];
  const inside = (r) => r.x >= inner.x && r.y >= inner.y && r.x + S <= inner.x + inner.width && r.y + S <= inner.y + inner.height;
  const clear = (r) => !others.some((o) => overlaps(r, o, 8));
  const found = tries.find((r) => inside(r) && clear(r)) ?? tries.find(inside);
  if (found) return found;
  // a very small area: the first try held inside it
  const r = tries[0];
  return box(Math.min(Math.max(r.x, inner.x), inner.x + inner.width - S), Math.min(Math.max(r.y, inner.y), inner.y + inner.height - S));
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ease = (t) => 1 - (1 - t) * (1 - t);

/**
 * The pointer. `deps`: sky() the skyling's window, overlay() the look's overlay window (null when none is ready), frame() the newest picture's frame,
 * areaOf(bounds) the usable area of the display a frame is on, othersOf() the rectangles to keep clear of (the day box). Only these touch a window.
 */
function createPointer(deps, opts = {}) {
  const o = { holdMs: HOLD_MS, glideMs: GLIDE_MS, stepMs: STEP_MS, fadeMs: FADE_MS, releaseMs: 450, ...opts };
  let active = null; // { home, reduced, timer }
  // the true home while the skyling is still gliding or fading back: a point made in that moment must not take a mid-flight place for home
  let returning = null;
  let endSeq = 0;
  const now = o.now ?? (() => Date.now());
  let token = 0; // a newer move cancels the one running
  const stats = { points: 0, dropped: 0, ends: 0, glides: 0, fades: 0 };

  const alive = (w) => w && !w.isDestroyed();
  const send = (w, channel, payload) => alive(w) && w.webContents.send(channel, payload);

  /** The window goes to `to`: in a straight line over the glide (transform-free: the window itself moves), or, reduced, with a fade. */
  async function move(win, to, reduced) {
    const mine = ++token;
    if (!alive(win)) return;
    if (reduced) {
      stats.fades++;
      const steps = Math.max(1, Math.round(o.fadeMs / o.stepMs / 2));
      for (let i = steps - 1; i >= 0; i--) {
        win.setOpacity?.(i / steps);
        await sleep(o.stepMs);
        if (mine !== token || !alive(win)) return;
      }
      win.setBounds({ ...win.getBounds(), x: to.x, y: to.y });
      for (let i = 1; i <= steps; i++) {
        win.setOpacity?.(i / steps);
        await sleep(o.stepMs);
        if (mine !== token || !alive(win)) return;
      }
      win.setOpacity?.(1);
      return;
    }
    stats.glides++;
    const from = win.getBounds();
    const n = Math.max(1, Math.round(o.glideMs / o.stepMs));
    for (let i = 1; i <= n; i++) {
      await sleep(o.stepMs);
      if (mine !== token || !alive(win)) return;
      const t = ease(i / n);
      win.setBounds({ ...from, x: Math.round(from.x + (to.x - from.x) * t), y: Math.round(from.y + (to.y - from.y) * t) });
    }
  }

  /** Shows a point: `{ x, y, label?, reduced }`, x and y in the newest picture. Answers at once; the glide and the hold go on by themselves. */
  function point(p) {
    const sky = deps.sky();
    const overlay = deps.overlay();
    const frame = deps.frame();
    if (!alive(sky) || !overlay || !frame) return { ok: false, reason: "There is no picture of your screen to point at." };
    if (frame.at != null && now() - frame.at > MAX_PICTURE_AGE_MS) {
      stats.dropped++;
      return { ok: false, reason: "That picture is too old to point at. Look again, then point." };
    }
    const spot = mapPoint(frame, p);
    if (!spot) {
      stats.dropped++;
      return { ok: false, reason: "That spot isn't on the picture, so I won't point." };
    }
    // being carried by hand: never fight it
    if (sky.__dragging) return { ok: false, reason: "I'm being moved just now." };
    const reduced = !!p.reduced;
    if (active) clearTimeout(active.timer);
    else {
      active = { home: returning ?? sky.getBounds(), reduced, timer: 0 };
      returning = null;
      sky.__pointing = true;
    }
    active.reduced = reduced;
    const fp = footprintBeside(spot, deps.areaOf(frame.bounds), deps.othersOf());
    const target = skylingWindow(fp, sky.__orient ?? ORIENT_DEFAULT, active.home);
    stats.points++;
    // which way it points: toward the spot, whichever side of it the character stands; the overlay keeps the words clear of where the character stands
    const toward = fp.x + fp.width / 2 >= spot.x ? "left" : "right";
    const standing = { x: fp.x - frame.bounds.x, y: fp.y - frame.bounds.y, width: fp.width, height: fp.height };
    send(overlay, "lf:point", { x: spot.x - frame.bounds.x, y: spot.y - frame.bounds.y, label: p.label || undefined, reduced, skyling: standing });
    send(sky, "lf:point-pose", { on: true, toward });
    void move(sky, target, reduced);
    active.timer = setTimeout(() => end(), o.holdMs);
    return { ok: true, spot };
  }

  /** Home: the ring goes, the pose ends, and the skyling goes back to exactly where it was (at once with `instant`, when the look is being closed). */
  function end({ instant = false } = {}) {
    if (!active) return false;
    const a = active;
    active = null;
    clearTimeout(a.timer);
    token++;
    stats.ends++;
    const sky = deps.sky();
    send(deps.overlay(), "lf:point", null);
    send(sky, "lf:point-pose", { on: false });
    if (!alive(sky)) return true;
    // `__pointing` stays on a moment after it is home, so the system's trailing "moved" never re-saves the place
    const release = () => setTimeout(() => !active && alive(sky) && (sky.__pointing = false), o.releaseMs);
    returning = instant ? null : a.home;
    const mineEnd = ++endSeq;
    if (instant) {
      sky.setBounds(a.home);
      sky.setOpacity?.(1);
      release();
    } else
      void move(sky, a.home, a.reduced).then(() => {
        // home again (a newer point has taken the home over by then)
        if (!active && endSeq === mineEnd) returning = null;
        release();
      });
    return true;
  }

  return { point, end, isPointing: () => !!active, home: () => active?.home ?? null, stats };
}

module.exports = { createPointer, mapPoint, frameOf, cropFrame, footprintBeside, HOLD_MS, GLIDE_MS, GAP, EDGE };
