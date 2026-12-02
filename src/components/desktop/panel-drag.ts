/**
 * Dragging LifeFlow for Mac's box by any empty part of its frame (owner, 2026-12-02). The page, not the system, moves the window,
 * so the cursor can say "grab" on the frame and "grabbing" while it moves (a system drag region ignores the page's cursor).
 * Pure: the caller feeds it screen positions and says how to move the window and when to ask for a frame.
 */
export const DRAG_SLOP_PX = 3;

export type PanelDragIO = {
  moveBy(dx: number, dy: number): void;
  end(): void;
  /** Runs `run` on the next frame (requestAnimationFrame); many moves in one frame are one window move. */
  frame(run: () => void): void;
  onGrab(on: boolean): void;
};

export function createPanelDrag(io: PanelDragIO) {
  let from: { x: number; y: number } | null = null;
  let moving = false;
  let pending = { dx: 0, dy: 0 };
  let queued = false;
  const flush = () => {
    queued = false;
    const { dx, dy } = pending;
    pending = { dx: 0, dy: 0 };
    if (dx || dy) io.moveBy(dx, dy);
  };
  return {
    down(x: number, y: number) {
      from = { x, y };
      moving = false;
      pending = { dx: 0, dy: 0 };
    },
    move(x: number, y: number) {
      if (!from) return;
      if (!moving) {
        if (Math.hypot(x - from.x, y - from.y) < DRAG_SLOP_PX) return;
        moving = true;
        io.onGrab(true);
      }
      pending.dx += x - from.x;
      pending.dy += y - from.y;
      from = { x, y };
      if (!queued) {
        queued = true;
        io.frame(flush);
      }
    },
    up() {
      if (!from) return;
      from = null;
      if (!moving) return;
      moving = false;
      flush();
      io.onGrab(false);
      io.end();
    },
    get moving() {
      return moving;
    },
    get active() {
      return from !== null;
    },
  };
}
