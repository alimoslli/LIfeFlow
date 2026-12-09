"use client";
import { useEffect, useRef } from "react";
import { SkyHome } from "@/components/skylings/sky-home";
import { homeHeight } from "@/components/skylings/sky-home";
import { useStory } from "@/components/story/scroll-story";
import { ART, STAR_ICON, SUN_ICON, runs, widthOf } from "@/components/skylings/home-art";
import { STAR_ITEMS, SUN_ITEMS, type HomeItem } from "@/lib/sky-home";
import { STAR_LOOKS, star } from "@/components/motion/celebration-art";
import type { CompanionKey } from "@/lib/companions";
import { cn } from "@/lib/utils";

/** What the stage shows at each step: the counts, and whose cloud it is. */
export type RewardData = { stars: number; suns: number; skyling: CompanionKey };

const BIGGEST = homeHeight({ stars: 400, suns: 15 });
const PHONE_BIGGEST = homeHeight({ stars: 400, suns: 15 }, true);

/** The sticky window: the real cloud, filling up as the steps go by. */
export function RewardStage() {
  const d = useStory<RewardData>({ stars: 0, suns: 0, skyling: "dawn" });
  return (
    <div
      className="relative overflow-hidden rounded-[1.75rem] bg-gradient-to-b from-night-4 via-night-3 to-night-2 ring-1 ring-white/15 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.6)]"
      data-testid="rewards-stage"
    >
      <div className="relative h-[17.5rem] sm:h-[19.75rem]" style={{ minHeight: undefined }}>
        <div
          className="pointer-events-none absolute inset-0 opacity-70"
          style={{ background: "radial-gradient(60% 50% at 70% 20%, rgba(255,220,132,0.22), transparent)", transform: "translateY(calc(var(--sp) * -24px))" }}
          aria-hidden
        />
        <SkyHome counts={{ stars: d.stars, suns: d.suns }} skyling={d.skyling} name="Your skyling" />
      </div>
      <p className="relative flex items-center justify-end gap-3 px-4 pb-3 text-[0.8125rem] font-semibold text-white/85">
        <span className="inline-flex items-center gap-1.5">
          <Pixel art={STAR_ICON} cell={3} />
          <span className="tabular-nums">{d.stars}</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Pixel art={SUN_ICON} cell={2} />
          <span className="tabular-nums">{d.suns}</span>
        </span>
      </p>
      <span className="hidden" data-h={BIGGEST + PHONE_BIGGEST} />
    </div>
  );
}

/** One of the owner's celebration stars (the same drawing as the burst on Today), painted once. */
export function RealStar({
  look = 0,
  face = "happy",
  size = 84,
  className,
}: {
  look?: number;
  face?: "happy" | "wink" | "hearts" | "proud";
  size?: number;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const src = star(STAR_LOOKS[look % STAR_LOOKS.length], face);
    c.width = src.width;
    c.height = src.height;
    c.getContext("2d")!.drawImage(src, 0, 0);
  }, [look, face]);
  return (
    <canvas
      ref={ref}
      width={21}
      height={21}
      style={{ width: size, height: size, imageRendering: "pixelated" }}
      className={cn("lf-star-bob", className)}
      aria-hidden
    />
  );
}

function Pixel({ art, cell, ghost }: { art: string[]; cell: number; ghost?: boolean }) {
  return (
    <svg
      width={widthOf(art) * cell}
      height={art.length * cell}
      viewBox={`0 0 ${widthOf(art)} ${art.length}`}
      shapeRendering="crispEdges"
      aria-hidden
      className="block"
    >
      {runs(art, ghost ? "rgb(255 255 255 / 0.9)" : undefined).map((r, i) => (
        <rect key={i} x={r.x} y={r.y} width={r.n} height={1} fill={r.fill} />
      ))}
    </svg>
  );
}

/** The things a count unlocks, in order, as small tiles with the real cloud art (a list the page reads in full without the stage). */
export function Ladder({ items, unit }: { items: HomeItem[]; unit: "star" | "sun" }) {
  return (
    <ul
      className="mt-5 grid grid-cols-3 gap-2 sm:grid-cols-6 lg:grid-cols-3 xl:grid-cols-6"
      aria-label={unit === "star" ? "What stars unlock" : "What suns unlock"}
    >
      {items.map((it) => {
        const art = ART[it.key];
        const cell = Math.max(1, Math.min(3, Math.floor(Math.min(36 / art.length, 64 / widthOf(art)))));
        return (
          <li key={it.key} className="flex flex-col items-center gap-1.5 rounded-2xl bg-white/[0.07] px-1.5 pt-3 pb-2.5 text-center ring-1 ring-white/12">
            <span className="flex h-10 items-end">
              <Pixel art={art} cell={cell} />
            </span>
            <span className="text-[0.75rem] leading-tight font-semibold text-white">{it.name}</span>
            <span className="text-[0.6875rem] text-[#ffdc84]">
              {it.at} {unit}
              {it.at === 1 ? "" : "s"}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
export { STAR_ITEMS, SUN_ITEMS };
