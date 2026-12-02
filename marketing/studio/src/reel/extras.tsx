import { Img, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Burst, F, PixelIcon, PixelSkyling, clamp, prog, useLayout } from "../kit";
import { COMPANION_KEYS } from "../app-bridge";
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
  kind: "title" | "chip" | "stamp" | "img" | "logos" | "cloud" | "skylings" | "frame" | "launch" | "chapter" | "flash" | "typing" | "star";
  /** "chapter": which part of how many (1 of 3), shown as three gold segments with the label */
  part?: number;
  parts?: number;
  /** "typing": cloud pictures for the words so far, each with the time (s, from the sticker's start) it appears */
  frames?: { img: string; t: number }[];
  /** any sticker: from this many seconds after it starts, it drops off the screen with gravity and a spin */
  fallAt?: number;
  /** "cloud": the app's pixel speech cloud (public/reel/brand/clouds/...), with an app pixel icon (an emoji the app maps) */
  icon?: string;
  /** "frame": the box the gold pixel frame draws around, as fractions of the frame */
  w?: number;
  h?: number;
  /** "launch": a second line under the title, smaller */
  sub?: string;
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
  // the pile tumbles: from fallAt (s after its start) it accelerates down and spins, each one a little differently
  if (s.fallAt !== undefined && f / fps > s.fallAt) {
    const d = f / fps - s.fallAt;
    const spin = ((s.x * 97) % 2 > 1 ? 1 : -1) * (40 + ((s.y * 131) % 1) * 80);
    base.transform = `translate(-50%, -50%) translate(${spin * d * 0.6 * L.u}px, ${2600 * d * d * L.u}px) rotate(${(s.rot ?? 0) + spin * d * 2}deg) scale(${scale})`;
  }
  if (s.kind === "chapter") {
    const n = s.parts ?? 3;
    return (
      <div
        style={{
          ...base,
          transform: `translate(-50%, -50%) translateY(${(1 - inn) * -30 * L.u}px)`,
          opacity: clamp(f / 5) * (1 - out),
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 10 * L.u,
          padding: `${14 * L.u}px ${26 * L.u}px`,
          borderRadius: 22 * L.u,
          background: "rgb(19 33 61 / 0.82)",
          boxShadow: "0 12px 30px rgb(0 0 0 / 0.3)",
        }}
      >
        <div style={{ fontFamily: F.ui, fontWeight: 600, fontSize: 30 * L.u, letterSpacing: "0.14em", color: "#fdf8ee", whiteSpace: "nowrap" }}>
          <span style={{ color: GOLD }}>
            {s.part}/{n}
          </span>{" "}
          · {(s.text ?? "").toUpperCase()}
        </div>
        <div style={{ display: "flex", gap: 8 * L.u }}>
          {Array.from({ length: n }, (_, i) => {
            const fill = i + 1 < (s.part ?? 1) ? 1 : i + 1 === s.part ? prog(f, 4, 22) : 0;
            return (
              <div key={i} style={{ width: 92 * L.u, height: 8 * L.u, borderRadius: 4 * L.u, background: "rgb(255 255 255 / 0.22)", overflow: "hidden" }}>
                <div style={{ width: `${fill * 100}%`, height: "100%", background: GOLD }} />
              </div>
            );
          })}
        </div>
      </div>
    );
  }
  if (s.kind === "flash") {
    // a camera flash: white for two frames, then it fades fast, with a faint shutter frame closing in
    const k = f / fps;
    const white = k < 0.07 ? 1 : Math.max(0, 1 - (k - 0.07) / 0.28);
    const shut = clamp(1 - Math.abs(k - 0.035) / 0.05);
    return (
      <>
        <div style={{ position: "absolute", inset: 0, background: "#fff", opacity: white * 0.92 }} />
        <div style={{ position: "absolute", inset: 0, boxShadow: `inset 0 0 0 ${shut * 220 * L.u}px rgb(8 12 26 / 0.9)` }} />
      </>
    );
  }
  if (s.kind === "typing") {
    // a cloud that types itself out: each picture is the cloud for the words so far (it grows as it hugs them)
    const k = f / fps;
    const cur = [...(s.frames ?? [])].reverse().find((x) => k >= x.t) ?? s.frames?.[0];
    if (!cur) return null;
    return (
      <div style={{ ...base, transform: `translate(-50%, -50%) scale(${(0.85 + 0.15 * inn) * (1 - out)})` }}>
        <Img src={staticFile(cur.img)} style={{ height: size * 0.5, imageRendering: "pixelated", filter: "drop-shadow(0 8px 14px rgb(0 0 0 / 0.28))" }} />
      </div>
    );
  }
  if (s.kind === "star") {
    // the app's pixel star pops, bursts in gold, and a "+1 star" lifts off it
    const pop = spring({ frame: f, fps, config: { damping: 8, stiffness: 260, mass: 0.5 } });
    const lift = prog(f, 6, 26);
    return (
      <>
        <Burst at={2} x={s.x * L.width} y={s.y * L.height} n={34} size={12 * L.u} spread={L.u} gravity={0.5 * L.u} />
        <div style={{ ...base, transform: `translate(-50%, -50%) scale(${pop * (1 - out)}) rotate(${(1 - pop) * -40}deg)` }}>
          <PixelIcon emoji="⭐" size={size} style={{ filter: "drop-shadow(0 0 18px rgb(255 215 122 / 0.9))" }} />
        </div>
        <div
          style={{
            position: "absolute",
            left: s.x * L.width,
            top: s.y * L.height - size * 0.75 - lift * 40 * L.u,
            transform: "translate(-50%, -50%)",
            opacity: lift * (1 - out),
            fontFamily: F.display,
            fontWeight: 700,
            fontSize: size * 0.42,
            color: GOLD,
            WebkitTextStroke: `${6 * L.u}px #13213d`,
            paintOrder: "stroke fill",
            whiteSpace: "nowrap",
          }}
        >
          +1 star
        </div>
      </>
    );
  }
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
        {s.icon && <PixelIcon emoji={s.icon} size={size * 0.62} />}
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
  if (s.kind === "cloud") {
    const bob = Math.sin((f / fps) * 2.4 + s.x * 7) * 6 * L.u;
    return (
      <div style={{ ...base, transform: `${base.transform} translateY(${bob}px)`, display: "flex", alignItems: "center", gap: 6 * L.u }}>
        {s.icon && <PixelIcon emoji={s.icon} size={size * 0.48} style={{ filter: "drop-shadow(0 6px 10px rgb(0 0 0 / 0.35))" }} />}
        <Img src={staticFile(s.img ?? "")} style={{ height: size * 0.5, imageRendering: "pixelated", filter: "drop-shadow(0 8px 14px rgb(0 0 0 / 0.28))" }} />
      </div>
    );
  }
  if (s.kind === "skylings") {
    // the five land one by one along an arc (Dawn to Dreamy, left to right), then cheer
    const r = (s.w ?? 0.34) * L.width;
    return (
      <>
        {COMPANION_KEYS.map((k, i) => {
          const ang = Math.PI * (1 - i / (COMPANION_KEYS.length - 1));
          const land = spring({ frame: f - i * 4, fps, config: { damping: 10, stiffness: 200, mass: 0.6 } });
          const x = s.x * L.width + Math.cos(ang) * r;
          const y = s.y * L.height - Math.sin(ang) * r * 0.55;
          const px = Math.round((s.size ?? 7) * L.u);
          return (
            <div
              key={k}
              style={{
                position: "absolute",
                left: x,
                top: y,
                transform: `translate(-50%, -50%) translateY(${(1 - land) * -120 * L.u}px) scale(${land * (1 - out)})`,
                filter: "drop-shadow(0 8px 14px rgb(0 0 0 / 0.3))",
              }}
            >
              <PixelSkyling who={k} scale={px} pose={f > 14 + i * 4 ? "celebrate" : "idle"} night={k === "moon" || k === "star"} />
            </div>
          );
        })}
      </>
    );
  }
  if (s.kind === "frame") {
    // a gold pixel frame drawing itself around a box (the campfire video's "in one place")
    const W = (s.w ?? 0.8) * L.width;
    const H = (s.h ?? 0.3) * L.height;
    const per = 2 * (W + H);
    const k = clamp(f / (0.6 * fps));
    const t = 8 * L.u;
    return (
      <svg
        style={{ position: "absolute", left: s.x * L.width - W / 2, top: s.y * L.height - H / 2, overflow: "visible", opacity: 1 - out }}
        width={W}
        height={H}
      >
        <rect
          x={0}
          y={0}
          width={W}
          height={H}
          fill="none"
          stroke="#ffd77a"
          strokeWidth={t}
          strokeDasharray={`${per * k} ${per}`}
          style={{ filter: "drop-shadow(0 0 10px rgb(255 215 122 / 0.8))" }}
          shapeRendering="crispEdges"
        />
      </svg>
    );
  }
  if (s.kind === "launch") {
    // the launch title: Fraunces Bold, soft white, the gold words, a navy edge
    const goldW = new Set((s.gold ?? "").split(" ").map(norm));
    const line = (txt: string, sz: number) =>
      txt.split(" ").map((w, i) => (
        <span key={i} style={{ color: goldW.has(norm(w)) ? GOLD : "#fdf8ee" }}>
          {w}{" "}
        </span>
      ));
    return (
      <div
        style={{
          ...base,
          transform: `translate(-50%, -50%) scale(${0.85 + 0.15 * inn})`,
          opacity: (0.7 + 0.3 * clamp(f / 4)) * (1 - out),
          width: L.width - L.safe.side,
          textAlign: "center",
          fontFamily: F.display,
          fontWeight: 700,
          color: "#fdf8ee",
          textShadow: `0 ${4 * L.u}px ${18 * L.u}px rgb(10 20 45 / 0.55)`,
          WebkitTextStroke: `${7 * L.u}px #13213d`,
          paintOrder: "stroke fill",
        }}
      >
        <div style={{ fontSize: size, lineHeight: 1.05 }}>{line(s.text ?? "", size)}</div>
        {s.sub && (
          <div
            style={{
              fontFamily: F.ui,
              fontWeight: 600,
              fontSize: size * 0.36,
              letterSpacing: "0.06em",
              marginTop: 14 * L.u,
              WebkitTextStroke: `${4 * L.u}px #13213d`,
            }}
          >
            {s.sub}
          </div>
        )}
      </div>
    );
  }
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

/**
 * Captions in the launch (pier and campfire) look: Fraunces Bold, soft white, a navy edge and shadow, no box; the line
 * builds word by word as it's said (to come: dim), and the word being said is gold.
 */
export function LaunchCaptions({ words, top, from = 0 }: { words: ReelWord[]; top: number; from?: number }) {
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
    if (cur.length && (chars > 24 || /[.?!]$/.test(prev.w) || (/,$/.test(prev.w) && chars > 12) || w.s - prev.e > 0.45)) (groups.push(cur), (cur = []));
    cur.push(w);
  }
  if (cur.length) groups.push(cur);
  const g = groups.find((g, i) => t >= g[0].s - 0.05 && t < Math.min(g[g.length - 1].e + 0.35, groups[i + 1]?.[0].s ?? Infinity));
  if (!g) return null;
  return (
    <div
      style={{
        position: "absolute",
        left: L.safe.side * 0.6,
        right: L.safe.side * 0.6,
        top,
        transform: "translateY(-50%)",
        textAlign: "center",
        fontFamily: F.display,
        fontWeight: 700,
        fontSize: 70 * L.u,
        lineHeight: 1.12,
      }}
    >
      {g.map((w, i) => {
        const said = t >= w.s - 0.03;
        const on = said && t < w.e + 0.06;
        const pop = prog(f, (w.s - 0.03) * fps, (w.s + 0.09) * fps);
        return (
          <span
            key={i}
            style={{
              display: "inline-block",
              margin: `0 ${9 * L.u}px`,
              color: on ? GOLD : "#fdf8ee",
              opacity: said ? 1 : 0.42,
              transform: `translateY(${(1 - pop) * 10 * L.u}px) scale(${0.92 + 0.08 * pop})`,
              WebkitTextStroke: `${8 * L.u}px #13213d`,
              paintOrder: "stroke fill",
              textShadow: `0 ${5 * L.u}px ${14 * L.u}px rgb(10 20 45 / 0.6)`,
            }}
          >
            {w.w}
          </span>
        );
      })}
    </div>
  );
}
