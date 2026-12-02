"use client";
import { useEffect } from "react";

/** How long a window that nobody is looking at or touching keeps moving before it holds still. */
export const IDLE_AFTER_MS = 6000;

/**
 * A transparent, always-visible window on a busy desktop must cost nothing while it is only sitting there (owner, 2026-12-02:
 * "messy, sometimes very low FPS"). It is "being looked at" while the pointer is over it, the window has focus, or something
 * touched it in the last few seconds. Otherwise <html> gets `data-lf-idle`: CSS pauses every animation (desktop.css) and the
 * sky's own timers skip their frames (sky.ts). Page Visibility counts too (a hidden page is idle at once).
 */
export function usePanelIdle() {
  useEffect(() => {
    const html = document.documentElement;
    let hovering = false;
    let timer = 0;
    const idle = () => html.setAttribute("data-lf-idle", "");
    const settle = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.hidden || (!hovering && !document.hasFocus())) idle();
        else settle();
      }, IDLE_AFTER_MS);
    };
    const wake = () => {
      html.removeAttribute("data-lf-idle");
      settle();
    };
    const enter = () => {
      hovering = true;
      wake();
    };
    const leave = () => {
      hovering = false;
      settle();
    };
    const visibility = () => (document.hidden ? idle() : wake());
    const opts = { passive: true } as const;
    window.addEventListener("pointermove", wake, opts);
    window.addEventListener("pointerdown", wake, opts);
    window.addEventListener("keydown", wake, opts);
    window.addEventListener("focus", wake, opts);
    window.addEventListener("blur", settle, opts);
    html.addEventListener("pointerenter", enter, opts);
    html.addEventListener("pointerleave", leave, opts);
    document.addEventListener("visibilitychange", visibility, opts);
    wake();
    return () => {
      window.clearTimeout(timer);
      html.removeAttribute("data-lf-idle");
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("blur", settle);
      html.removeEventListener("pointerenter", enter);
      html.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
}
