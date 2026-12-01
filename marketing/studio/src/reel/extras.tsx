import { Img, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { F, clamp, prog, useLayout } from "../kit";
import type { ReelWord } from "./Reel";

/**
 * On-screen extras for real-footage reels, all placed on the edit timeline (seconds):
 * - stickers: a kinetic title, a logo or icon, an emoji chip, or a slammed stamp, popping in on a spoken word
 * - kicks: a quick zoom punch with a little shake on a beat ("so, so, so")
 * - captions in the bold short-form style: 1 to 3 words, upper case, the spoken word in gold
 */
export type ReelSticker = {
  at: number;
  until: number;
  /** centre, as a fraction of the frame */
  x: number;
  y: number;
  /** "title": big condensed headline; "chip": emoji + word pill; "stamp": slammed tilted label; "img": a picture; "logos": pictures with joiners */
  kind: "title" | "chip" | "stamp" | "img" | "logos";
  text?: string;
  /** words in the title set in gold */
  gold?: string;
  emoji?: string;
  img?: string;
  /** for "logos": pictures and joiners in a row, e.g. ["reel/brand/canvas.png", "+", "app-brand/lifeflow-mark-512.png"] */
  row?: string[];
  size?: number;
  rot?: number;
  color?: string;
};
export type ReelKick = { at: number; amt: number };

const GOLD = "#ffd77a";
const INK = "#0a0e1c";
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9']/g, "");

/** scale and shake from zoom kicks at time t */
export function kickAt(kicks: ReelKick[] | undefined, t: number) {
  let s = 0;
  let dx = 0;
  let dy = 0;
  for (const k of kicks ?? []) {
    const d = t - k.at;
    if (d < 0 || d > 0.45) continue;
    const env = Math.exp(-d * 9);
    s += k.amt * env;
    dx += k.amt * 140 * env * Math.sin(d * 70);
    dy += k.amt * 90 * env * Math.cos(d * 55);
  }
  return { s: 1 + s, dx, dy };
}

function Pic({ src, size, round }: { src: string; size: number; round?: boolean }) {
  return (
    <Img
      src={staticFile(src)}
      style={{ width: size, height: size, objectFit: "contain", borderRadius: round ? size * 0.22 : 0, filter: "drop-shadow(0 10px 22px rgb(0 0 0 / 0.45))" }}
    />
  );
}

export function Sticker({ s }: { s: ReelSticker }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = useLayout();
  const len = (s.until - s.at) * fps;
  const inn = spring({ frame: f, fps, config: { damping: 11, stiffness: 220, mass: 0.6 } });
  const out = prog(f, len - 5, len);
  const slam = s.kind === "stamp" ? 1 + 1.3 * (1 - clamp(f / 5)) : 1;
  // titles are readable from their first frame (the opening title is the thumbnail): they settle instead of growing from nothing
  const scale = (s.kind === "stamp" ? slam : s.kind === "title" ? 0.8 + 0.2 * inn : inn) * (1 - out);
  const size = (s.size ?? 200) * L.u;
  const base: React.CSSProperties = {
    position: "absolute",
    left: s.x * L.width,
    top: s.y * L.height,
    transform: `translate(-50%, -50%) rotate(${s.rot ?? 0}deg) scale(${scale})`,
    opacity: s.kind === "stamp" ? clamp(f / 2) * (1 - out) : 1,
  };
  if (s.kind === "title") {
    const goldW = new Set((s.gold ?? "").split(" ").map(norm));
    return (
      <div style={{ ...base, width: L.width - L.safe.side * 1.2, textAlign: "center" }}>
        <span
          style={{
            fontFamily: F.mission,
            fontStretch: "78%",
            fontWeight: 800,
            fontSize: size,
            lineHeight: 0.98,
            color: "#fff",
            WebkitTextStroke: `${12 * L.u}px ${INK}`,
            paintOrder: "stroke fill",
            textShadow: `0 ${8 * L.u}px 0 rgb(0 0 0 / 0.35)`,
          }}
        >
          {(s.text ?? "").split(" ").map((w, i) => (
            <span key={i} style={{ color: goldW.has(norm(w)) ? GOLD : "#fff" }}>
              {w}{" "}
            </span>
          ))}
        </span>
      </div>
    );
  }
  if (s.kind === "chip")
    return (
      <div
        style={{
          ...base,
          display: "flex",
          alignItems: "center",
          gap: 14 * L.u,
          padding: `${14 * L.u}px ${26 * L.u}px ${14 * L.u}px ${18 * L.u}px`,
          borderRadius: 999,
          background: "rgb(255 255 255 / 0.94)",
          boxShadow: "0 14px 34px rgb(0 0 0 / 0.35)",
          whiteSpace: "nowrap",
        }}
      >
        {s.emoji && <span style={{ fontSize: size * 0.62, lineHeight: 1 }}>{s.emoji}</span>}
        {s.img && <Pic src={s.img} size={size * 0.62} round />}
        <span style={{ fontFamily: F.mission, fontStretch: "82%", fontWeight: 800, fontSize: size * 0.44, color: INK, letterSpacing: "0.02em" }}>{s.text}</span>
      </div>
    );
  if (s.kind === "stamp")
    return (
      <div
        style={{
          ...base,
          padding: `${10 * L.u}px ${28 * L.u}px`,
          border: `${9 * L.u}px solid ${s.color ?? "#ff4d5a"}`,
          borderRadius: 18 * L.u,
          background: "rgb(255 255 255 / 0.12)",
          fontFamily: F.mission,
          fontStretch: "75%",
          fontWeight: 800,
          fontSize: size * 0.5,
          color: s.color ?? "#ff4d5a",
          letterSpacing: "0.04em",
          whiteSpace: "nowrap",
          textShadow: "0 4px 18px rgb(0 0 0 / 0.35)",
        }}
      >
        {s.text}
      </div>
    );
  if (s.kind === "logos")
    return (
      <div
        style={{
          ...base,
          display: "flex",
          alignItems: "center",
          gap: 22 * L.u,
          padding: `${20 * L.u}px ${30 * L.u}px`,
          borderRadius: 40 * L.u,
          background: "rgb(255 255 255 / 0.95)",
          boxShadow: "0 18px 44px rgb(0 0 0 / 0.38)",
        }}
      >
        {(s.row ?? []).map((r, i) =>
          /\.(png|jpe?g|svg|webp)$/.test(r) ? (
            <Pic key={i} src={r} size={size} round={r.includes("lifeflow")} />
          ) : (
            <span key={i} style={{ fontFamily: F.mission, fontWeight: 800, fontSize: size * 0.5, color: INK }}>
              {r}
            </span>
          ),
        )}
      </div>
    );
  return (
    <div style={base}>
      <Pic src={s.img ?? ""} size={size} round={(s.img ?? "").includes("lifeflow")} />
    </div>
  );
}

/** Bold short-form captions: 1 to 3 words (at most ~14 letters), upper case, spoken word in gold and lifted. */
export function BoldCaptions({ words, keywords, top, from = 0 }: { words: ReelWord[]; keywords: Set<string>; top: number; from?: number }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = useLayout();
  const t = f / fps;
  if (t < from) return null;
  const groups: ReelWord[][] = [];
  let cur: ReelWord[] = [];
  for (const w of words.filter((w) => w.s >= from - 0.01)) {
    const prev = cur[cur.length - 1];
    const chars = cur.reduce((a, x) => a + x.w.length + 1, 0) + w.w.length;
    if (cur.length && (cur.length === 3 || chars > 15 || /[.?!,]$/.test(prev.w) || w.s - prev.e > 0.3)) (groups.push(cur), (cur = []));
    cur.push(w);
  }
  if (cur.length) groups.push(cur);
  const gi = groups.findIndex((g, i) => t >= g[0].s - 0.04 && t < Math.min(g[g.length - 1].e + 0.25, groups[i + 1]?.[0].s ?? Infinity));
  if (gi < 0) return null;
  const g = groups[gi];
  const pop = spring({ frame: f - Math.round((g[0].s - 0.04) * fps), fps, config: { damping: 12, stiffness: 260, mass: 0.5 } });
  return (
    <div
      style={{
        position: "absolute",
        left: L.safe.side * 0.5,
        right: L.safe.side * 0.5,
        top,
        transform: `translateY(-50%) scale(${0.7 + 0.3 * pop})`,
        textAlign: "center",
      }}
    >
      <span style={{ fontFamily: F.mission, fontStretch: "82%", fontWeight: 800, fontSize: 98 * L.u, lineHeight: 1.04, textTransform: "uppercase" }}>
        {g.map((w, i) => {
          const on = t >= w.s - 0.02 && t < w.e + 0.08;
          const key = keywords.has(norm(w.w));
          return (
            <span
              key={i}
              style={{
                display: "inline-block",
                margin: `0 ${20 * L.u}px`,
                transformOrigin: "50% 60%",
                color: on || key ? GOLD : "#fff",
                transform: on ? "translateY(-6%) scale(1.1)" : "none",
                WebkitTextStroke: `${11 * L.u}px ${INK}`,
                paintOrder: "stroke fill",
                textShadow: `0 ${7 * L.u}px 0 rgb(0 0 0 / 0.32)`,
              }}
            >
              {w.w.replace(/[,.]$/, "")}
            </span>
          );
        })}
      </span>
    </div>
  );
}
