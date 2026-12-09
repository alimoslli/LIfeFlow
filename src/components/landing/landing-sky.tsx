"use client";
import { useEffect, useRef, type CSSProperties } from "react";
import { weatherCloudStyle } from "@/components/skylings/cloud-tile";

/**
 * One continuous sky behind the whole landing page: it goes from the moonlit night through dawn into morning as you scroll down,
 * so no section has its own edge. The stops are measured from the sections (data-sky) and the gradient is painted by CSS first with
 * fallback positions, so it is a seamless gradient without JS and under reduced motion. One layer of pixel clouds and stars drifts
 * across all of it (transform only, off under reduced motion), and the browser's own bar takes the colour at the top of the window.
 */
const NIGHT = "#142451";
const STOPS: { at: string; color: string; fallback: string }[] = [
  { at: "top", color: NIGHT, fallback: "0%" },
  { at: "skylings", color: "#17305f", fallback: "16%" },
  { at: "moments", color: "#2a5f93", fallback: "30%" },
  { at: "sunrise", color: "#2a5a8e", fallback: "62%" },
  { at: "sunrise-mid", color: "#e98a4f", fallback: "67%" },
  { at: "sunrise-end", color: "#fde3b5", fallback: "73%" },
  { at: "morning", color: "#f6f8fb", fallback: "75%" },
];
const CLOUDS: [string, string, number, number][] = [
  ["-6%", "10%", -0.05, 0],
  ["70%", "17%", 0.07, 1],
  ["10%", "27%", 0.04, 2],
  ["75%", "36%", -0.06, 0],
  ["-4%", "46%", 0.05, 1],
  ["68%", "55%", -0.04, 2],
];
const STARS: [string, string, number][] = [
  ["8%", "5%", 0.02],
  ["90%", "9%", -0.03],
  ["44%", "21%", 0.03],
  ["94%", "31%", -0.02],
  ["4%", "40%", 0.035],
  ["50%", "49%", -0.025],
  ["88%", "58%", 0.02],
];

const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => {
  const x = rgb(a);
  const y = rgb(b);
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
};

export function LandingSky() {
  const layer = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = layer.current;
    const page = el?.parentElement;
    if (!el || !page) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const metas = Array.from(document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]'));
    let tops: number[] = [];
    let raf = 0;
    const measure = () => {
      const base = page.getBoundingClientRect().top + scrollY;
      const at = (sel: string, end = false) => {
        const n = page.querySelector<HTMLElement>(sel);
        if (!n) return null;
        const r = n.getBoundingClientRect();
        return (end ? r.bottom : r.top) + scrollY - base;
      };
      const sun = at('[data-sky="sunrise"]');
      const sunEnd = at('[data-sky="sunrise"]', true);
      const raw = [
        0,
        at("#skylings"),
        at("#moments"),
        sun,
        sun !== null && sunEnd !== null ? sun + (sunEnd - sun) * 0.45 : null,
        sun !== null && sunEnd !== null ? sun + (sunEnd - sun) * 0.85 : null,
        sunEnd,
      ];
      if (raw.some((v) => v === null)) return;
      tops = raw as number[];
      el.style.background = `linear-gradient(to bottom, ${STOPS.map((s, i) => `${s.color} ${Math.round(tops[i])}px`).join(", ")}, ${STOPS[6].color} 100%)`;
      el.style.setProperty("--h", `${page.offsetHeight}px`);
    };
    const colorAt = (y: number) => {
      if (!tops.length) return NIGHT;
      let i = 0;
      while (i < tops.length - 1 && y > tops[i + 1]) i++;
      if (i >= tops.length - 1) return STOPS[6].color;
      const t = Math.max(0, Math.min(1, (y - tops[i]) / Math.max(1, tops[i + 1] - tops[i])));
      return mix(STOPS[i].color, STOPS[i + 1].color, t);
    };
    const frame = () => {
      raf = 0;
      const base = page.getBoundingClientRect().top + scrollY;
      const c = colorAt(scrollY - base);
      metas.forEach((m) => m.setAttribute("content", c));
      if (!reduce) {
        const y = scrollY;
        el.querySelectorAll<HTMLElement>("[data-k]").forEach((n) => {
          n.style.transform = `translate3d(${(y * Number(n.dataset.k)).toFixed(1)}px,0,0)`;
        });
      }
    };
    const on = () => raf || (raf = requestAnimationFrame(frame));
    measure();
    frame();
    const ro = new ResizeObserver(() => (measure(), on()));
    ro.observe(page);
    addEventListener("scroll", on, { passive: true });
    addEventListener("load", measure);
    return () => {
      ro.disconnect();
      removeEventListener("scroll", on);
      removeEventListener("load", measure);
      cancelAnimationFrame(raf);
    };
  }, []);
  const fallback = `linear-gradient(to bottom, ${STOPS.map((s) => `${s.color} ${s.fallback}`).join(", ")}, ${STOPS[6].color} 100%)`;
  return (
    <div ref={layer} className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" style={{ background: fallback }} aria-hidden>
      {CLOUDS.map(([l, t, k, i], n) => (
        <span key={n} data-k={k} className="rw-drift absolute block" style={{ left: l, top: t }}>
          <span className="rw-pcloud block" style={weatherCloudStyle(i, "tip") as CSSProperties} />
        </span>
      ))}
      {STARS.map(([l, t, k], n) => (
        <span key={n} data-k={k} className="rw-drift absolute block" style={{ left: l, top: t }}>
          <span className="rw-pstar block" style={{ animationDelay: `${n * 0.6}s` }} />
        </span>
      ))}
    </div>
  );
}
