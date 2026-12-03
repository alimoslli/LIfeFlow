"use strict";

/**
 * The pixel arithmetic of a look (owner's yes, 2026-12-02), pure and with no Electron in it, so it is tested on made-up pictures.
 * A picture here is a BGRA bitmap (four bytes a pixel, as Electron's nativeImage gives it). Nothing is written anywhere.
 */
const LONG_SIDE = 1280;
/** What a look sends at most on a long side: the whole screen, or a circled crop at its own pixels (never drawn larger than it is). */
const SEND_LONG_SIDE = 2048;
/** JPEG quality, best first. Pixels matter more than this to a reader of small text, so quality steps down before the picture is drawn smaller. */
const JPEG_QUALITY = 92;
const JPEG_QUALITIES = [JPEG_QUALITY, 84, 76];
/** What may go through the live call's data channel as one message (a browser's limit is 256 KiB; the JSON around the picture takes a little). */
const CALL_BUDGET_BYTES = 180_000;
/** What may go to the schedule reader (a web request: the host's limit is 4.5 MB, base64 adds a third). */
const READ_BUDGET_BYTES = 3_200_000;
const SHRINK = 0.85;
const MIN_LONG = 640;

/**
 * The sharpest picture that fits `budget` bytes. `encode(width, height, quality)` answers `{ png, jpeg }` (Buffers: the PNG, and a JPEG at that
 * quality) at that size. Starts at the native size (long side at most 2048, never larger than it is) and takes the smaller of PNG and JPEG.
 * Over the budget, the JPEG first steps down in quality (92, 84, 76: small text stays readable, and it keeps every pixel); only when even that
 * is too big is the picture drawn a little smaller (never below a long side of 640; then it is what it is). Pure: made-up encoders in tests.
 */
function pickEncoding(w, h, encode, budget = READ_BUDGET_BYTES, max = SEND_LONG_SIDE) {
  let size = fitLongSide(w, h, max);
  for (;;) {
    let best = null;
    for (const quality of JPEG_QUALITIES) {
      const { png, jpeg } = encode(size.width, size.height, quality);
      best = png.length <= jpeg.length ? { mime: "image/png", buffer: png } : { mime: "image/jpeg", buffer: jpeg, quality };
      if (best.buffer.length <= budget) break;
    }
    const long = Math.max(size.width, size.height);
    if (best.buffer.length <= budget || long * SHRINK < MIN_LONG) return { ...best, width: size.width, height: size.height, shrunk: long < Math.max(w, h) };
    size = fitLongSide(size.width, size.height, Math.floor(long * SHRINK));
  }
}

const dataUrl = (e) => `data:${e.mime};base64,${e.buffer.toString("base64")}`;

/** The size a `w` x `h` picture is drawn at so its long side is at most `max` (never larger than it is). */
function fitLongSide(w, h, max = LONG_SIDE) {
  const long = Math.max(w, h);
  if (!(long > 0)) return { width: 0, height: 0 };
  if (long <= max) return { width: Math.round(w), height: Math.round(h) };
  const k = max / long;
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

/** The box around a loop of points, kept inside a `w` x `h` picture, or null for a loop too small to be one (a click, a straight line). */
function loopRect(points, w, h) {
  if (!Array.isArray(points) || points.length < 3) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x0 = Math.max(0, Math.floor(Math.min(...xs)));
  const y0 = Math.max(0, Math.floor(Math.min(...ys)));
  const x1 = Math.min(w, Math.ceil(Math.max(...xs)));
  const y1 = Math.min(h, Math.ceil(Math.max(...ys)));
  return x1 - x0 >= 8 && y1 - y0 >= 8 ? { x: x0, y: y0, width: x1 - x0, height: y1 - y0 } : null;
}

/** A loop's points as numbers inside sane bounds: anything else is refused (the page is ours, but the shell never trusts a message). */
function cleanLoop(raw, maxPoints = 2000) {
  if (!Array.isArray(raw) || raw.length < 3 || raw.length > maxPoints) return null;
  const out = [];
  for (const p of raw) {
    if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || Math.abs(p.x) > 100000 || Math.abs(p.y) > 100000) return null;
    out.push({ x: p.x, y: p.y });
  }
  return out;
}

/**
 * Paints everything OUTSIDE the loop plain white, in place (even-odd, row by row: the cost is rows x edges, not pixels x edges).
 * What is inside the loop is not touched. The loop is in this bitmap's own pixels.
 */
function whiteOutside(bitmap, width, height, loop) {
  const n = loop.length;
  for (let y = 0; y < height; y++) {
    const cy = y + 0.5;
    const xs = [];
    for (let i = 0; i < n; i++) {
      const a = loop[i];
      const b = loop[(i + 1) % n];
      if ((a.y <= cy && b.y > cy) || (b.y <= cy && a.y > cy)) xs.push(a.x + ((cy - a.y) / (b.y - a.y)) * (b.x - a.x));
    }
    xs.sort((p, q) => p - q);
    const row = y * width * 4;
    const paint = (from, to) => {
      const a = Math.max(0, Math.ceil(from - 0.5));
      const b = Math.min(width, Math.ceil(to - 0.5));
      if (b > a) bitmap.fill(0xff, row + a * 4, row + b * 4);
    };
    if (xs.length < 2) {
      paint(0, width);
      continue;
    }
    // the stretches before the first edge, between each pair (an even number of edges later) and after the last are outside
    paint(0, xs[0]);
    for (let i = 1; i + 1 < xs.length; i += 2) paint(xs[i], xs[i + 1]);
    paint(xs[xs.length - 1], width);
  }
  return bitmap;
}

/** A copy of a rectangle of a BGRA bitmap. */
function cropBitmap(bitmap, width, rect) {
  const out = Buffer.alloc(rect.width * rect.height * 4);
  for (let y = 0; y < rect.height; y++) {
    const from = ((rect.y + y) * width + rect.x) * 4;
    bitmap.copy(out, y * rect.width * 4, from, from + rect.width * 4);
  }
  return out;
}

module.exports = {
  SEND_LONG_SIDE,
  JPEG_QUALITY,
  JPEG_QUALITIES,
  CALL_BUDGET_BYTES,
  READ_BUDGET_BYTES,
  pickEncoding,
  dataUrl,
  LONG_SIDE,
  fitLongSide,
  loopRect,
  cleanLoop,
  whiteOutside,
  cropBitmap,
};
