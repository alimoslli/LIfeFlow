/**
 * Tells what the person is doing to the skyling on their screen (LifeFlow for Mac): a click, a double-click, a drag, or petting
 * (the mouse moving back and forth over it). Pure, with the clock passed in, so it is tested without a browser.
 *
 * A single click is reported the moment the button goes up (never delayed to wait for a second), so the bubble opens right away.
 * The second click of a double-click is reported as "double" instead of "click": the first click already did the opening, so the
 * second only plays (the jump) and never toggles the bubble back.
 */
export const DRAG_PX = 4;
export const DOUBLE_MS = 380;
/** How far one stroke of petting goes at least, how fast the turns must come, and the rest it takes between two pets. */
export const PET_STROKE_PX = 8;
export const PET_WINDOW_MS = 1400;
export const PET_TURNS = 3;
export const PET_REST_MS = 2500;

export type GestureEvent =
  { type: "click" } | { type: "double" } | { type: "dragStart" } | { type: "drag"; dx: number; dy: number } | { type: "dragEnd" } | { type: "pet" };

export function createGestures(o: { now: () => number; emit: (e: GestureEvent) => void }) {
  let press: { x: number; y: number; dragged: boolean } | null = null;
  let lastClick = -Infinity;
  // petting: the pointer moves over the skyling with the button up, and turns back after real strokes
  let lastX: number | null = null;
  let dir = 0;
  let extreme = 0; // where the current stroke began
  let turns: number[] = [];
  let lastPet = -Infinity;
  const resetPet = () => {
    lastX = null;
    dir = 0;
    turns = [];
  };
  return {
    down(x: number, y: number) {
      press = { x, y, dragged: false };
      resetPet();
    },
    move(x: number, y: number) {
      const s = press;
      if (s) {
        const dx = x - s.x;
        const dy = y - s.y;
        if (!s.dragged && Math.hypot(dx, dy) < DRAG_PX) return;
        if (!s.dragged) {
          s.dragged = true;
          lastClick = -Infinity;
          o.emit({ type: "dragStart" });
        }
        o.emit({ type: "drag", dx, dy });
        s.x = x;
        s.y = y;
        return;
      }
      const t = o.now();
      if (lastX === null || t - lastPet < PET_REST_MS) {
        lastX = x;
        return;
      }
      const d = Math.sign(x - lastX);
      if (d === 0) return;
      if (dir === 0) {
        dir = d;
        extreme = lastX;
      } else if (d !== dir) {
        // a turn counts only after a real stroke, so a jitter of the hand is not petting
        if (Math.abs(lastX - extreme) >= PET_STROKE_PX) {
          turns = [...turns, t].filter((at) => t - at <= PET_WINDOW_MS);
          if (turns.length >= PET_TURNS) {
            lastPet = t;
            resetPet();
            lastX = x;
            o.emit({ type: "pet" });
            return;
          }
        }
        dir = d;
        extreme = lastX;
      }
      lastX = x;
    },
    up() {
      const s = press;
      press = null;
      if (!s) return;
      if (s.dragged) return o.emit({ type: "dragEnd" });
      const t = o.now();
      if (t - lastClick <= DOUBLE_MS) {
        lastClick = -Infinity;
        return o.emit({ type: "double" });
      }
      lastClick = t;
      o.emit({ type: "click" });
    },
    /** The pointer left (or the window lost it): a stroke in progress is forgotten. */
    leave() {
      resetPet();
    },
    pressed: () => press !== null,
  };
}
