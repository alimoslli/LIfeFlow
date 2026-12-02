"use client";
import { useState } from "react";
import { createPanelDrag } from "./panel-drag";
import { desktop } from "./bridge";

/** What counts as the frame: anything marked data-drag, unless a button, link or field sits in it. */
export const isFrame = (el: EventTarget | null) => el instanceof Element && !!el.closest("[data-drag]") && !el.closest("button, a, input, textarea, select");

/**
 * Props for the box's root: a press on an empty part of its frame moves the window (see panel-drag.ts). While it is carried the
 * root has `data-dragging` (desktop.css turns every cursor into "grabbing").
 */
export function usePanelDrag() {
  const [drag] = useState(() =>
    createPanelDrag({
      moveBy: (dx, dy) => desktop()?.moveBy(dx, dy),
      end: () => desktop()?.dragEnd(),
      frame: (run) => requestAnimationFrame(run),
      onGrab: () => {},
    }),
  );
  return {
    onPointerDown(e: React.PointerEvent) {
      if (e.button !== 0 || !isFrame(e.target)) return;
      try {
        (e.target as Element).setPointerCapture(e.pointerId);
      } catch {
        // no live pointer to hold (a synthetic one): the window still follows the screen position
      }
      drag.down(e.screenX, e.screenY);
    },
    onPointerMove(e: React.PointerEvent) {
      if (!drag.active) return;
      drag.move(e.screenX, e.screenY);
      if (drag.moving) e.currentTarget.setAttribute("data-dragging", "");
    },
    onPointerUp(e: React.PointerEvent) {
      drag.up();
      e.currentTarget.removeAttribute("data-dragging");
    },
    onPointerCancel(e: React.PointerEvent) {
      drag.up();
      e.currentTarget.removeAttribute("data-dragging");
    },
  };
}
