"use client";
import { useEffect, useRef, useState } from "react";
import { celebrate } from "@/components/motion/burst";
import { primeSound } from "@/components/motion/sound";
import { prefersReducedMotion } from "@/components/motion/gsap";
import { SkyHome, homeHeight } from "@/components/skylings/sky-home";
import { SkyButton, SkyLink } from "@/components/skylings/sky-button";
import { SkylingSprite } from "@/components/skylings/sprite";
import { ART, STAR_ICON, SUN_ICON, runs, widthOf } from "@/components/skylings/home-art";
import { STAR_ITEMS, SUN_ITEMS, type HomeItem } from "@/lib/sky-home";
import { COMPANIONS, ownsNight, type CompanionKey } from "@/lib/companions";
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
    <svg width={widthOf(art) * cell} height={art.length * cell} viewBox={`0 0 ${widthOf(art)} ${art.length}`} shapeRendering="crispEdges" aria-hidden className="block">
      {runs(art, locked ? "rgb(255 255 255 / 0.35)" : undefined).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.n} height={1} fill={r.fill} />
      ))}
    </svg>
  );
}

function Shelf({ items, n, icon, label }: { items: HomeItem[]; n: number; icon: string[]; label: string }) {
  return (
    <div className="flex items-center gap-2" role="group" aria-label={label}>
      <span className="w-6 shrink-0">
        <Pixel art={icon} cell={icon.length > 8 ? 2 : 3} />
      </span>
      <ul className="grid flex-1 gap-1.5" style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}>
        {items.map((it) => {
          const have = n >= it.at;
          const art = ART[it.key];
          const cell = Math.max(1, Math.min(2, Math.floor(Math.min(24 / art.length, 40 / widthOf(art)))));
          return (
            <li key={it.key} title={it.name} className={cn("flex h-12 flex-col items-center justify-end gap-0.5 rounded-xl pb-1 ring-1", have ? "bg-white/15 ring-[#ffdc84]/60" : "bg-white/[0.05] ring-white/10")}>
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
  function tryStar(e: React.MouseEvent<HTMLButtonElement>) {
    if (!nextStar || busy) return;
    primeSound();
    const r = e.currentTarget.getBoundingClientRect();
    setBusy("star");
    const reduce = prefersReducedMotion();
    celebrate(r, "small", "Done");
    if (reduce) {
      setStars(nextStar.at);
      setShown(nextStar.at);
      setBusy("");
      return;
    }
    later(() => tickTo(stars, nextStar.at, 700), 500);
    later(() => (setStars(nextStar.at), setBusy("")), 1300);
  }
  function trySun(e: React.MouseEvent<HTMLButtonElement>) {
    if (!nextSun || busy) return;
    primeSound();
    const r = e.currentTarget.getBoundingClientRect();
    setBusy("sun");
    celebrate(r, "big", "Goal reached!");
    later(() => (setSuns(nextSun.at), setBusy("")), prefersReducedMotion() ? 0 : 2600);
  }
  const counts = { stars, suns };
  const hp = homeHeight(counts, true);
  const hd = homeHeight(counts);

  return (
    <div className="mt-8" data-testid="rewards-demo">
      {/* the five, by name; the one you tap speaks */}
      <div className="relative">
        <p key={who} className="lf-say mx-auto mb-3 w-fit max-w-full rounded-2xl bg-white px-4 py-2 text-center text-[0.9375rem] font-semibold text-[#1b2c4a] shadow-lg after:absolute after:top-full after:left-1/2 after:-translate-x-1/2 after:border-[7px] after:border-transparent after:border-t-white after:content-[''] relative" role="status">
          {SAYS[who]}
        </p>
        <ul className="grid grid-cols-5 gap-1.5 sm:gap-3">
          {COMPANIONS.map((c) => (
            <li key={c.key}>
              <button
                type="button"
                onClick={() => setWho(c.key)}
                aria-pressed={who === c.key}
                className={cn("flex min-h-11 w-full flex-col items-center gap-1 rounded-2xl px-1 py-2 ring-1 transition", who === c.key ? "bg-white/15 ring-[#ffdc84]/70" : "bg-white/[0.05] ring-white/10 hover:bg-white/10")}
              >
                <SkylingSprite companion={c.key} night={ownsNight(c.key)} hopOnClick={false} className="h-11 w-11 sm:h-14 sm:w-14" />
                <span className="text-[0.75rem] font-semibold text-white">{c.name}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>

      {/* its cloud: the real one, with most things still locked */}
      <div className="relative mt-4 overflow-hidden rounded-[1.5rem] bg-gradient-to-b from-night-4 via-night-3 to-night-2 ring-1 ring-white/15">
        <div className="relative h-[var(--hp)] transition-[height] duration-500 sm:h-[var(--hd)]" style={{ ["--hp" as string]: `${hp}px`, ["--hd" as string]: `${hd}px` }}>
          <SkyHome counts={counts} skyling={who} name={COMPANIONS.find((c) => c.key === who)!.name} />
        </div>
        <div className="space-y-2 px-3 pt-2 pb-3">
          <Shelf items={STAR_ITEMS} n={stars} icon={STAR_ICON} label="Star items" />
          <Shelf items={SUN_ITEMS} n={suns} icon={SUN_ICON} label="Sun items" />
        </div>
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        <SkyButton variant="sun" chip={false} skyling={who} onClick={tryStar} disabled={!nextStar || !!busy} className="min-h-11 w-full">
          Try it: finish a task
        </SkyButton>
        <SkyButton variant="sun" chip={false} skyling={who} onClick={trySun} disabled={!nextSun || !!busy} className="min-h-11 w-full">
          Try it: reach a goal
        </SkyButton>
      </div>
      <p className="mt-2.5 text-center text-[0.8125rem] text-white/70" aria-live="polite">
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
