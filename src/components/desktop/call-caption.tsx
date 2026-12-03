"use client";
import { useEffect, useRef, useState } from "react";
import { nextCaption, stayFor, type CaptionLine } from "@/lib/call-caption";
import { prefersReducedMotion } from "@/components/motion/gsap";

const FADE_MS = 300;

/** What the caption line is told: a heard line (a finished transcript) or the skyling's words so far. */
export type CaptionEvent = { who: "you" | "her"; text: string; final: boolean };

/**
 * The call's one caption line in the skyling's bubble (owner's yes, 2026-12-03): the newest of what was heard and what is being said, at most two
 * short lines, fading a few seconds after the turn. Plain text in the app's own text colours and size (rem, so it follows Text size, and light and
 * dark both read); it never moves: with reduced motion it simply appears and goes. `feed` is called with each event by the call.
 */
export function useCallCaption() {
  const [line, setLine] = useState<CaptionLine | null>(null);
  const [shown, setShown] = useState(false);
  const timers = useRef<number[]>([]);
  const lineRef = useRef<CaptionLine | null>(null);
  const clear = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clear, []);
  const feed = (ev: CaptionEvent) => {
    const next = nextCaption(lineRef.current, ev);
    if (next === lineRef.current) return;
    lineRef.current = next;
    setLine(next);
    if (!next) return;
    clear();
    setShown(true);
    timers.current.push(
      window.setTimeout(() => {
        setShown(false);
        // gone from the page once it has faded (at once with reduced motion)
        timers.current.push(
          window.setTimeout(
            () => {
              lineRef.current = null;
              setLine(null);
            },
            prefersReducedMotion() ? 0 : FADE_MS,
          ),
        );
      }, stayFor(next)),
    );
  };
  return { line, shown, feed };
}

export function CallCaption({ line, shown }: { line: CaptionLine | null; shown: boolean }) {
  if (!line) return null;
  return (
    <p
      className={`px-1 text-[0.9375rem] leading-snug [text-wrap:balance] transition-opacity duration-300 motion-reduce:transition-none ${line.who === "you" ? "text-muted" : "text-text"} ${shown ? "opacity-100" : "opacity-0"}`}
      style={{ display: "-webkit-box", WebkitBoxOrient: "vertical", WebkitLineClamp: 2, overflow: "hidden" }}
      aria-live="polite"
      data-testid="desktop-caption"
      data-who={line.who}
    >
      {line.who === "you" ? <span className="sr-only">You said: </span> : null}
      {line.who === "you" ? `“${line.text}”` : line.text}
    </p>
  );
}
