"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { celebrate } from "@/components/motion/burst";
import { primeSound } from "@/components/motion/sound";
import { prefersReducedMotion } from "@/components/motion/gsap";
import { SkyHome, homeHeight } from "@/components/skylings/sky-home";
import { SkyButton, SkyLink } from "@/components/skylings/sky-button";
import { SkylingSprite } from "@/components/skylings/sprite";
import { ART, STAR_ICON, SUN_ICON, runs, widthOf } from "@/components/skylings/home-art";
import { STAR_ITEMS, SUN_ITEMS, type HomeItem } from "@/lib/sky-home";
import { COMPANIONS, ownsNight, type CompanionKey } from "@/lib/companions";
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

function Pixel({ art, cell, locked }: { art: string[]; cell: number; locked?: boolean }) {
  return (
    <svg
      width={widthOf(art) * cell}
      height={art.length * cell}
      viewBox={`0 0 ${widthOf(art)} ${art.length}`}
      shapeRendering="crispEdges"
      aria-hidden
      className="block"
    >
      {runs(art, locked ? "rgb(255 255 255 / 0.35)" : undefined).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.n} height={1} fill={r.fill} />
      ))}
    </svg>
  );
}

function Shelf({ items, n, icon, label, popped }: { items: HomeItem[]; n: number; icon: string[]; label: string; popped: string }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <span className="rw-shelf-icon w-6 shrink-0">
        <Pixel art={icon} cell={icon.length > 8 ? 2 : 3} />
      </span>
      <ul className="grid flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((it) => {
          const have = n >= it.at;
          const art = ART[it.key];
          const cell = Math.max(1, Math.min(2, Math.floor(Math.min(24 / art.length, 40 / widthOf(art)))));
          return (
            <li
              key={it.key}
              title={it.name}
              data-have={have ? "yes" : "no"}
              className={cn("rw-item flex h-12 flex-col items-center justify-end gap-0.5 pb-1", popped === it.key && "rw-pop")}
            >
              <Pixel art={art} cell={cell} locked={!have} />
              <span className={cn("text-[0.625rem] leading-none font-semibold tabular-nums", have ? "text-[#ffdc84]" : "text-white/55")}>
                <span className="sr-only">{it.name}, </span>
                {have ? "yours" : `${it.at}`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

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
  const counts = { stars, suns };
  const hp = homeHeight(counts, true);
  const hd = homeHeight(counts);

  return (
    <div className="mt-8" data-testid="rewards-demo">
      {/* the five, by name; the one you tap speaks */}
      <div className="relative">
        <p
          key={who}
          className="lf-say rw-bubble mx-auto mb-5 w-fit max-w-full text-center text-[0.9375rem] font-semibold"
          style={weatherCloudStyle(0, "tip") as CSSProperties}
          role="status"
        >
          <span className="rw-bubble-in">{SAYS[who]}</span>
        </p>
        <ul className="grid grid-cols-5 gap-x-3 gap-y-2 sm:gap-x-8">
          {COMPANIONS.map((c, i) => (
            <li key={c.key} className="min-w-0">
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

      {/* its cloud: the real one, with most things still locked */}
      <div ref={cloudRef} className="relative mt-6">
        <div
          className="relative h-[var(--hp)] transition-[height] duration-500 sm:h-[var(--hd)]"
          style={{ ["--hp" as string]: `${hp}px`, ["--hd" as string]: `${hd}px` }}
        >
          <SkyHome counts={counts} skyling={who} name={COMPANIONS.find((c) => c.key === who)!.name} />
        </div>
        <div className="space-y-2 pt-2">
          <Shelf items={STAR_ITEMS} n={stars} icon={STAR_ICON} label="Star items" popped={popped} />
          <Shelf items={SUN_ITEMS} n={suns} icon={SUN_ICON} label="Sun items" popped={popped} />
        </div>
      </div>

      <div className="mt-5 grid gap-6 sm:grid-cols-2 sm:gap-4">
        <div className="flex flex-col gap-2.5">
          <p className="text-center text-[1rem] font-semibold text-balance text-white sm:min-h-12">Done with something? That&apos;s a star.</p>
          <SkyButton variant="sun" chip={false} skyling={who} onClick={tryStar} disabled={!nextStar || !!busy} className="min-h-11 w-full">
            Try it: finish a task
          </SkyButton>
        </div>
        <div className="flex flex-col gap-2.5">
          <p className="text-center text-[1rem] font-semibold text-balance text-white sm:min-h-12">Big wins earn a sun, and the sun builds something new.</p>
          <SkyButton variant="sun" chip={false} skyling={who} onClick={trySun} disabled={!nextSun || !!busy} className="min-h-11 w-full">
            Try it: reach a goal
          </SkyButton>
        </div>
      </div>
      <p className="mt-4 h-5 text-center text-[0.9375rem] font-semibold text-[#ffdc84]" aria-live="polite">
        {unlocked && (
          <span key={unlocked} className="rw-pop inline-block">
            Unlocked: {unlocked}
          </span>
        )}
      </p>
      <p className="mt-1 text-center text-[0.8125rem] text-white/70">
        <span className="tabular-nums">
          {shown} stars · {suns} {suns === 1 ? "sun" : "suns"}
        </span>
        {" · "}A demo. In the app, a star is a finished task, class or shift. A sun is a goal reached.
      </p>
      <div className="mt-4 flex justify-center">
        <SkyLink href={signupHref} skyling={who} cheer>
          Pick yours
        </SkyLink>
      </div>
    </div>
  );
}
