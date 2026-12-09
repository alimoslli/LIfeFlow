"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { celebrate } from "@/components/motion/burst";
import { primeSound } from "@/components/motion/sound";
import { prefersReducedMotion } from "@/components/motion/gsap";
import { SkyHome, homeHeight } from "@/components/skylings/sky-home";
import { SkyButton, SkyLink } from "@/components/skylings/sky-button";
import { SkylingSprite } from "@/components/skylings/sprite";
import { STAR_ICON, SUN_ICON, runs, widthOf } from "@/components/skylings/home-art";
import { STAR_ITEMS, SUN_ITEMS } from "@/lib/sky-home";
import { COMPANIONS, ownsNight, type CompanionKey } from "@/lib/companions";
import { Accent } from "@/components/story/scroll-story";
import { weatherCloudStyle } from "@/components/skylings/cloud-tile";
import { cn } from "@/lib/utils";

/** One short line each, about what the skyling is like (no facts about anyone's account). */
const SAYS: Record<CompanionKey, string> = {
  dawn: "I'm up before you.",
  ray: "I'm looking after your day.",
  goldie: "No rush. We'll sort it out.",
  star: "I can see what's coming.",
  moon: "I'm here late with you.",
};

export function RewardsDemo({ signupHref }: { signupHref: string }) {
  const [who, setWho] = useState<CompanionKey>("ray");
  const [stars, setStars] = useState(5);
  const [suns, setSuns] = useState(1);
  const [shown, setShown] = useState(5);
  const [popped, setPopped] = useState("");
  const unlocked = [...STAR_ITEMS, ...SUN_ITEMS].find((i) => i.key === popped)?.name ?? "";
  const cloudRef = useRef<HTMLDivElement>(null);
  const [busy, setBusy] = useState<"" | "star" | "sun">("");
  const timers = useRef<number[]>([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const nextStar = STAR_ITEMS.find((i) => i.at > stars);
  const nextSun = SUN_ITEMS.find((i) => i.at > suns);

  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion()) return;
    const clamp = (v: number) => Math.max(0, Math.min(1, v));
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    let raf = 0;
    const apply = () => {
      raf = 0;
      const sec = el.closest("section") ?? el;
      const r = sec.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = clamp((vh - r.top) / (vh * 0.9));
      const q = clamp((vh - r.top) / (vh + r.height));
      sec.style.setProperty("--rw-p", p.toFixed(3));
      el.querySelectorAll<HTMLElement>("[data-in]").forEach((n) => {
        const [from, span, rise] = n.dataset.in!.split(",").map(Number);
        const t = ease(clamp((p - from) / span));
        n.style.opacity = String(t);
        n.style.transform = `translate3d(0, ${((1 - t) * rise).toFixed(1)}px, 0)`;
      });
      sec.querySelectorAll<HTMLElement>("[data-par]").forEach((n) => {
        n.style.transform = `translate3d(${((q - 0.5) * Number(n.dataset.par)).toFixed(1)}px, 0, 0)`;
      });
    };
    const on = () => raf || (raf = requestAnimationFrame(apply));
    apply();
    addEventListener("scroll", on, { passive: true });
    addEventListener("resize", on);
    return () => {
      removeEventListener("scroll", on);
      removeEventListener("resize", on);
      cancelAnimationFrame(raf);
    };
  }, []);
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));
  const tickTo = (from: number, to: number, ms: number) => {
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setShown(Math.round(from + (to - from) * k));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  /** The star or sun flies from the button to the cloud (transform and opacity only), then the new item pops. */
  const fly = (from: DOMRect, icon: string[], done: () => void) => {
    const to = cloudRef.current?.getBoundingClientRect();
    if (!to || prefersReducedMotion()) return done();
    const el = document.createElement("div");
    el.setAttribute("aria-hidden", "true");
    el.className = "rw-fly";
    el.style.cssText = `position:fixed;left:${from.left + from.width / 2 - 12}px;top:${from.top + from.height / 2 - 12}px;width:24px;height:24px;z-index:60;pointer-events:none;will-change:transform,opacity`;
    el.innerHTML = `<svg width="24" height="24" viewBox="0 0 ${widthOf(icon)} ${icon.length}" shape-rendering="crispEdges">${runs(icon)
      .map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.n}" height="1" fill="${r.fill}"/>`)
      .join("")}</svg>`;
    document.body.appendChild(el);
    const dx = to.left + to.width / 2 - (from.left + from.width / 2);
    const dy = to.top + Math.min(to.height / 2, 140) - (from.top + from.height / 2);
    const a = el.animate(
      [
        { transform: "translate(0,0) scale(1)", opacity: 1 },
        { transform: `translate(${dx * 0.5}px,${dy * 0.5 - 60}px) scale(1.5)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${dx}px,${dy}px) scale(0.8)`, opacity: 0.2 },
      ],
      { duration: 700, easing: "cubic-bezier(0.4, 0, 0.2, 1)" },
    );
    a.onfinish = () => (el.remove(), done());
  };
  function tryStar(e: React.MouseEvent<HTMLButtonElement>) {
    if (!nextStar || busy) return;
    primeSound();
    const r = e.currentTarget.getBoundingClientRect();
    setBusy("star");
    const reduce = prefersReducedMotion();
    celebrate(r, "small", "Done");
    const land = () => {
      setStars(nextStar.at);
      setPopped(nextStar.key);
      setBusy("");
    };
    if (reduce) {
      setShown(nextStar.at);
      return land();
    }
    fly(r, STAR_ICON, () => (tickTo(stars, nextStar.at, 500), land()));
  }
  function trySun(e: React.MouseEvent<HTMLButtonElement>) {
    if (!nextSun || busy) return;
    primeSound();
    const r = e.currentTarget.getBoundingClientRect();
    setBusy("sun");
    celebrate(r, "big", "Goal reached!");
    const land = () => (setSuns(nextSun.at), setPopped(nextSun.key), setBusy(""));
    if (prefersReducedMotion()) return land();
    fly(r, SUN_ICON, () => later(land, 0));
  }

  const ghost = { stars: 9999, suns: 99 };
  return (
    <div className="relative" data-testid="rewards-demo" ref={root}>
      {/* the sky behind: it deepens as you arrive; pixel clouds and stars drift at their own speeds */}
      <div className="rw-sky pointer-events-none absolute -inset-x-6 -inset-y-14 sm:-inset-x-8" aria-hidden>
        <span className="rw-dusk absolute inset-0" />
        {[
          ["-6%", "34%", -90, 0],
          ["62%", "30%", 140, 1],
          ["20%", "74%", -60, 2],
        ].map(([l, t, d, i], k) => (
          <span key={k} data-par={d} className="rw-drift absolute block" style={{ left: l as string, top: t as string }}>
            <span className="rw-pcloud block" style={weatherCloudStyle(i as number, "tip") as CSSProperties} />
          </span>
        ))}
        {[
          ["3%", "58%", 40],
          ["84%", "12%", -50],
          ["46%", "58%", 70],
          ["90%", "64%", -30],
          ["6%", "48%", 55],
        ].map(([l, t, d], k) => (
          <span key={k} data-par={d} className="rw-drift absolute block" style={{ left: l as string, top: t as string }}>
            <span className="rw-pstar block" style={{ animationDelay: `${k * 0.6}s` }} />
          </span>
        ))}
      </div>
      <h2
        data-in="0,0.5,40"
        className="font-display relative text-center text-[2.5rem] leading-[1.05] font-medium tracking-[-0.035em] text-balance text-white sm:text-[3.5rem]"
      >
        Every thing you finish <Accent>lights up your sky.</Accent>
      </h2>
      <p data-in="0.1,0.5,30" className="relative mx-auto mt-3 max-w-xl text-center text-[1.0625rem] text-balance text-white/80">
        Tick a to-do, get a star. Reach a goal, earn a sun. Watch your skyling&apos;s cloud grow.
      </p>
      {/* the five, by name; the one you tap speaks */}
      <div className="relative mt-6">
        <p
          key={who}
          className="lf-say rw-bubble mx-auto mb-4 w-fit max-w-full text-center text-[0.9375rem] font-semibold"
          style={weatherCloudStyle(0, "tip") as CSSProperties}
          role="status"
        >
          <span className="rw-bubble-in">{SAYS[who]}</span>
        </p>
        <ul className="grid grid-cols-5 gap-x-3 gap-y-2 sm:gap-x-8">
          {COMPANIONS.map((c, i) => (
            <li key={c.key} className="min-w-0" data-in={`${0.2 + i * 0.07},0.25,36`}>
              <button
                type="button"
                onClick={() => setWho(c.key)}
                aria-pressed={who === c.key}
                className="rw-who flex min-h-11 w-full flex-col items-center gap-1.5 py-1"
              >
                <span
                  className={cn("rw-bob block", who === c.key && "rw-hop")}
                  style={{ ["--d" as string]: `${i * 0.7}s`, ["--t" as string]: `${3.2 + i * 0.45}s` }}
                >
                  <SkylingSprite companion={c.key} night={ownsNight(c.key)} hopOnClick={false} className="h-11 w-11 sm:h-14 sm:w-14" />
                </span>
                <span className="rw-name text-[0.75rem] font-semibold text-white">{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* its cloud: faint outlines of what is still locked, filling in when it is yours */}
      <div ref={cloudRef} data-in="0.5,0.4,60" className={cn("relative mt-4", popped && "rw-settle")} key={popped}>
        <div
          className="relative h-[var(--hp)] sm:h-[var(--hd)]"
          style={{ ["--hp" as string]: `${homeHeight(ghost, true)}px`, ["--hd" as string]: `${homeHeight(ghost)}px` }}
        >
          <div className="rw-ghost pointer-events-none absolute inset-0" aria-hidden>
            <SkyHome counts={ghost} skyling={null} name="" />
          </div>
          <div className="absolute inset-0">
            <SkyHome counts={{ stars, suns }} skyling={who} name={COMPANIONS.find((c) => c.key === who)!.name} />
          </div>
        </div>
      </div>

      <p className="relative mt-3 text-center text-[1rem] font-semibold text-balance text-white">
        Done with something? That&apos;s a star. Big wins earn a sun, and the sun builds something new.
      </p>
      <div className="relative mt-3 grid grid-cols-2 gap-2.5">
        <SkyButton
          variant="sun"
          chip={false}
          skyling={who}
          onClick={tryStar}
          disabled={!nextStar || !!busy}
          className="min-h-11 w-full !px-2 text-[0.875rem] sm:text-base"
        >
          Try it: finish a task
        </SkyButton>
        <SkyButton
          variant="sun"
          chip={false}
          skyling={who}
          onClick={trySun}
          disabled={!nextSun || !!busy}
          className="min-h-11 w-full !px-2 text-[0.875rem] sm:text-base"
        >
          Try it: reach a goal
        </SkyButton>
      </div>
      <p className="relative mt-3 h-5 text-center text-[0.9375rem] font-semibold text-[#ffdc84]" aria-live="polite">
        {unlocked && (
          <span key={unlocked} className="rw-pop inline-block">
            Unlocked: {unlocked}
          </span>
        )}
      </p>
      <p className="relative text-center text-[0.8125rem] text-white/70">
        <span className="tabular-nums">
          {shown} stars · {suns} {suns === 1 ? "sun" : "suns"}
        </span>
        {" · "}A demo. In the app, a star is a finished task, class or shift. A sun is a goal reached.
      </p>
      <div className="relative mt-3 flex justify-center">
        <SkyLink href={signupHref} skyling={who} cheer>
          Pick yours
        </SkyLink>
      </div>
    </div>
  );
}
