"use client";
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { prefersReducedMotion } from "@/components/motion/gsap";
import { cn } from "@/lib/utils";
import "./story.css";

/**
 * A small pattern for the front page's scroll stories (prototype, 2026-12-09). Three pieces:
 *  - ScrollStory: the section. It lays out a sticky `stage` beside (laptop) or above (phone) the steps, and sets `--sp`
 *    (0 to 1, how far through the section you are) for CSS to use.
 *  - StoryStep: one beat. When it crosses the middle of the screen it becomes the active step and hands the stage its `data`.
 *  - Reveal: any block that eases in once when it comes into view.
 * Content never depends on the animation: everything is in the page and visible without JS; effects are armed
 * only after hydration, and with reduced motion nothing is armed (the stage then follows the steps without easing).
 */
const Ctx = createContext<{ data: Record<string, unknown>; index: number; setActive: (i: number, d: Record<string, unknown>) => void }>({
  data: {},
  index: 0,
  setActive: () => {},
});

/** The data of the step now in the middle of the screen, for a stage. */
export function useStory<T extends Record<string, unknown>>(fallback: T): T & { index: number } {
  const c = useContext(Ctx);
  return { ...fallback, ...(c.data as T), index: c.index };
}

export function ScrollStory({ stage, children, className, id }: { stage: ReactNode; children: ReactNode; className?: string; id?: string }) {
  const root = useRef<HTMLDivElement>(null);
  const [state, set] = useState<{ index: number; data: Record<string, unknown> }>({ index: 0, data: {} });
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    el.dataset.armed = prefersReducedMotion() ? "still" : "on";
    let raf = 0;
    const tick = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight)));
      el.style.setProperty("--sp", p.toFixed(3));
    };
    const on = () => (raf ||= requestAnimationFrame(tick));
    tick();
    window.addEventListener("scroll", on, { passive: true });
    return () => (window.removeEventListener("scroll", on), cancelAnimationFrame(raf));
  }, []);
  return (
    <Ctx.Provider value={{ ...state, setActive: (index, data) => set((s) => (s.index === index ? s : { index, data })) }}>
      <div ref={root} id={id} className={cn("lf-story", className)}>
        <div className="lf-story-stage">{stage}</div>
        <div className="lf-story-steps">{children}</div>
      </div>
    </Ctx.Provider>
  );
}

export function StoryStep({ index, data, children, className }: { index: number; data?: Record<string, unknown>; children: ReactNode; className?: string }) {
  const el = useRef<HTMLDivElement>(null);
  const { setActive, index: active } = useContext(Ctx);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    const node = el.current;
    if (!node) return;
    // the band across the middle of the screen: a step is "now" while it crosses it
    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            setActive(index, data ?? {});
            setSeen(true);
          }
        }),
      { rootMargin: "-42% 0px -42% 0px" },
    );
    io.observe(node);
    return () => io.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index]);
  return (
    <div ref={el} className={cn("lf-step", className)} data-seen={seen || undefined} data-now={active === index || undefined}>
      {children}
    </div>
  );
}

/** Eases in once when it scrolls into view (`delay` in ms for a stagger). Visible from the start without JS or with reduced motion. */
export function Reveal({ children, className, delay = 0, as: Tag = "div" }: { children: ReactNode; className?: string; delay?: number; as?: "div" | "li" | "p" }) {
  const el = useRef<HTMLElement>(null);
  const [state, setState] = useState<"" | "armed" | "in">("");
  useEffect(() => {
    const node = el.current;
    if (!node || prefersReducedMotion()) return;
    const r = node.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.92) return; // already in view: leave it be, no flash
    setState("armed");
    const io = new IntersectionObserver(([e]) => e.isIntersecting && (setState("in"), io.disconnect()), { rootMargin: "0px 0px -8% 0px" });
    io.observe(node);
    return () => io.disconnect();
  }, []);
  const T = Tag as "div";
  return (
    <T ref={el as never} className={cn("lf-reveal", className)} data-r={state || undefined} style={{ "--d": `${delay}ms` } as CSSProperties}>
      {children}
    </T>
  );
}

/** A heading in the page's display serif, upright; words in <Accent> lean a little and take the sun-button yellow. */
export function Accent({ children }: { children: ReactNode }) {
  return <em className="lf-accent">{children}</em>;
}
