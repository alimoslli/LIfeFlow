"use client";
import { useEffect } from "react";
import { gsap, prefersReducedMotion } from "./gsap";

// A hint of depth, not a swing (owner, 2026-12-05: "it's a bit too much").
const MAX_DEG = 2.5;

/**
 * 3D depth for cards marked `data-tilt`: with a mouse they lean toward the
 * pointer; on touch they press in toward the finger and spring back. One
 * delegated listener for the whole app, so cards need no wrapper component.
 * A card never stays leaning: scrolling, the mouse leaving the window, the window losing focus or the tab hiding all settle it
 * (owner, 2026-12-05: cards stayed tilted after a fast scroll, because the page moved under a still mouse and no pointer event came).
 */
export function TiltLayer() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let current: HTMLElement | null = null;
    const lean = (el: HTMLElement, e: PointerEvent, depth: number, scale: number) => {
      const r = el.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      // Big cards lean less, so wide panels don't swing.
      const k = Math.min(1, 320 / Math.max(r.width, 1)) * depth;
      gsap.to(el, {
        rotateY: x * MAX_DEG * 2 * k,
        rotateX: -y * MAX_DEG * 2 * k,
        scale,
        transformPerspective: 900,
        duration: 0.35,
        ease: "power2.out",
        overwrite: "auto",
      });
    };
    const settle = (el: HTMLElement) => gsap.to(el, { rotateX: 0, rotateY: 0, scale: 1, duration: 0.6, ease: "elastic.out(1, 0.6)", overwrite: "auto" });
    const target = (e: PointerEvent) => (e.target as Element | null)?.closest<HTMLElement>("[data-tilt]") ?? null;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const el = target(e);
      if (current && current !== el) settle(current);
      current = el;
      if (el) lean(el, e, 1, 1);
    };
    const onDown = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      const el = target(e);
      if (!el) return;
      current = el;
      lean(el, e, 0.8, 0.98);
    };
    const onUp = () => {
      if (current) settle(current);
      current = null;
    };
    // the mouse left the page (relatedTarget is null when it leaves the window)
    const onOut = (e: MouseEvent) => {
      if (!e.relatedTarget) onUp();
    };
    const onHidden = () => {
      if (document.hidden) onUp();
    };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("pointerdown", onDown, { passive: true });
    document.addEventListener("pointerup", onUp, { passive: true });
    document.addEventListener("pointercancel", onUp, { passive: true });
    document.addEventListener("pointerleave", onUp);
    document.addEventListener("mouseout", onOut, { passive: true });
    // capture: a scroll inside any panel counts, not only the page's own
    document.addEventListener("scroll", onUp, { passive: true, capture: true });
    document.addEventListener("wheel", onUp, { passive: true });
    document.addEventListener("visibilitychange", onHidden);
    window.addEventListener("blur", onUp);
    return () => {
      document.removeEventListener("mouseout", onOut);
      document.removeEventListener("scroll", onUp, { capture: true });
      document.removeEventListener("wheel", onUp);
      document.removeEventListener("visibilitychange", onHidden);
      window.removeEventListener("blur", onUp);
      document.removeEventListener("pointermove", onMove);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("pointerup", onUp);
      document.removeEventListener("pointercancel", onUp);
      document.removeEventListener("pointerleave", onUp);
    };
  }, []);
  return null;
}
