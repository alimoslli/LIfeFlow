/**
 * The skyling sees your screen (owner's yes, 2026-12-02; docs/desktop/SPEC.md "Sees your screen"). The pure parts, shared by the
 * server, the app's pages and the tests. Nothing here touches a picture's pixels beyond arithmetic, and nothing is stored.
 */

/** The longest side a picture may have when it leaves the person's device (owner: "downscaled to a long side of 1280"). */
export const SCREEN_LONG_SIDE = 1280;
export const SCREEN_JPEG_QUALITY = 0.8;
/** What a conversation keeps of a look: never the picture (SPEC "What is sent to the AI, kept, and thrown away"). */
export const SEEN_LINE = "(looked at your screen)";
/** The most a picture may weigh when it arrives, as bytes (a circled part at its own pixels, up to 2048 on its long side, as a PNG or a JPEG 92; a web request may carry 4.5 MB). */
export const SCREEN_MAX_BYTES = 3_200_000;

/** The size a picture of `w` x `h` is drawn at so its long side is at most `max`; never larger than it is. */
export function fitLongSide(w: number, h: number, max = SCREEN_LONG_SIDE): { width: number; height: number } {
  const long = Math.max(w, h);
  if (!(long > 0)) return { width: 0, height: 0 };
  if (long <= max) return { width: Math.round(w), height: Math.round(h) };
  const k = max / long;
  return { width: Math.max(1, Math.round(w * k)), height: Math.max(1, Math.round(h * k)) };
}

export type Point = { x: number; y: number };
export type Rect = { x: number; y: number; width: number; height: number };

/** The box around a drawn loop. Null for fewer than 3 points or a loop with no area (a click, a straight line). */
export function loopBounds(points: Point[]): Rect | null {
  if (points.length < 3) return null;
  const xs = points.map((p) => p.x);
  const ys = points.map((p) => p.y);
  const x = Math.min(...xs);
  const y = Math.min(...ys);
  const width = Math.max(...xs) - x;
  const height = Math.max(...ys) - y;
  return width >= 8 && height >= 8 ? { x, y, width, height } : null;
}

const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/**
 * Where a card of `size` sits BESIDE the circled `area` inside `bounds` (a screen, or the page): first free of the area and of
 * everything in `avoid` (the skyling, the note), trying the right, the left, below, then above; the card is then kept inside the
 * bounds. Null when it fits nowhere without lying over the area: the caller then docks the card to the nearest edge, still clear of it.
 * "Nothing lies over anything" (CLAUDE.md, Glass design): the area is never covered.
 */
export function placeCard(area: Rect, size: { width: number; height: number }, bounds: Rect, avoid: Rect[] = [], gap = 16): Rect | null {
  const { width, height } = size;
  const midY = Math.min(Math.max(area.y + area.height / 2 - height / 2, bounds.y + gap), bounds.y + bounds.height - height - gap);
  const midX = Math.min(Math.max(area.x + area.width / 2 - width / 2, bounds.x + gap), bounds.x + bounds.width - width - gap);
  const tries: Rect[] = [
    { x: area.x + area.width + gap, y: midY, width, height },
    { x: area.x - gap - width, y: midY, width, height },
    { x: midX, y: area.y + area.height + gap, width, height },
    { x: midX, y: area.y - gap - height, width, height },
  ];
  const inside = (r: Rect) => r.x >= bounds.x && r.y >= bounds.y && r.x + r.width <= bounds.x + bounds.width && r.y + r.height <= bounds.y + bounds.height;
  const free = (r: Rect) => inside(r) && !overlaps(r, area) && avoid.every((a) => !overlaps(r, a));
  return tries.find(free) ?? tries.find((r) => inside(r) && !overlaps(r, area)) ?? null;
}

/** A data-URL picture: only JPEG or PNG, base64, and its bytes counted without decoding it into memory twice. */
export function parseImageDataUrl(raw: unknown): { mimeType: "image/jpeg" | "image/png"; base64: string; bytes: number } | null {
  if (typeof raw !== "string") return null;
  const m = /^data:(image\/jpeg|image\/png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(raw);
  if (!m) return null;
  const base64 = m[2];
  const bytes = Math.floor((base64.length * 3) / 4) - (base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0);
  return { mimeType: m[1] as "image/jpeg" | "image/png", base64, bytes };
}

/** The first bytes really are the format the label says (a JPEG starts FF D8 FF, a PNG 89 50 4E 47). */
export function imageMagicOk(mimeType: string, base64: string): boolean {
  const head = typeof Buffer !== "undefined" ? Buffer.from(base64.slice(0, 16), "base64") : Uint8Array.from(atob(base64.slice(0, 16)), (c) => c.charCodeAt(0));
  if (mimeType === "image/jpeg") return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  return head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
}
