"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { prefersReducedMotion } from "@/components/motion/gsap";

/** How long the sheet takes to zoom back (the CSS uses the same). */
const CLOSE_MS = 180;

/**
 * A sheet over HQ's one screen (ONE-SCREEN.md): a person, or the work list. The address carries it (`?desk=` or
 * `?work=1`), so it opens on its own after a send and Back closes it. It zooms in when it opens and back when it closes
 * (transform and opacity, stilled under reduced motion); Close, the dim behind it and Escape all return to the screen
 * where he was. It is an open `<dialog>`, so the live refresh waits while it's up.
 */
export function Sheet({
  labelledBy,
  testId,
  closeHref = "/hq",
  toEnd = false,
  children,
}: {
  labelledBy: string;
  testId?: string;
  closeHref?: string;
  /** Open scrolled to its end (he just sent something in its chat). */
  toEnd?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [closing, setClosing] = useState(false);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const close = () => {
    if (closing) return;
    setClosing(true);
    setTimeout(() => router.push(closeHref, { scroll: false }), prefersReducedMotion() ? 0 : CLOSE_MS);
  };
  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });
  useEffect(() => {
    closeBtn.current?.focus({ preventScroll: true });
    if (toEnd && body.current) body.current.scrollTop = body.current.scrollHeight;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeRef.current();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toEnd]);
  return (
    <div className="hq-sheet-layer" data-closing={closing ? "" : undefined}>
      <button type="button" className="hq-sheet-dim" aria-hidden tabIndex={-1} onClick={close} />
      <dialog open aria-modal="true" aria-labelledby={labelledBy} className="hq-sheet" data-testid={testId}>
        <div className="hq-sheet-top">
          <button ref={closeBtn} type="button" className="hq-back" aria-label="Back to Headquarters" onClick={close}>
            <PixelIcon name="close" className="h-4 w-4" />
          </button>
        </div>
        <div ref={body} className="hq-sheet-body">
          {children}
        </div>
      </dialog>
    </div>
  );
}
