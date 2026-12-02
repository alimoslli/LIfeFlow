import { Img, spring, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { Burst, F, PixelIcon, PixelSkyling, clamp, easeInOut, prog, useLayout } from "../kit";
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
  kind:
    | "title"
    | "chip"
    | "stamp"
    | "img"
    | "logos"
    | "cloud"
    | "skylings"
    | "frame"
    | "launch"
    | "chapter"
    | "flash"
    | "typing"
    | "star"
    | "polaroid"
    | "photo"
    | "wordmark"
    | "bars"
    | "shade"
    | "card"
    | "roll";
  /** "chapter": which part of how many (1 of 3), shown as three gold segments with the label */
  part?: number;
  parts?: number;
  /** "chapter": the chapter before, so the pill morphs from it (label rolls up, width eases, next segment fills) */
  fromText?: string;
  /**
   * "photo": a real photo full screen (under the captions). fg: the same photo's people cut out (RGBA, same size), which
   * push in faster than the room behind them (a 2.5D parallax push); fx/fy: where the people are (fractions);
   * from: the polaroid it grows out of (centre x/y and width, fractions of the frame, and its tilt);
   * develop: it comes up out of white, like a print; "polaroid": photo width in px is `size`
   */
  fg?: string;
  fx?: number;
  fy?: number;
  from?: { x: number; y: number; w: number; rot?: number };
  develop?: boolean;
  /** "bars": seconds after the start when the bars climb (on "going up") */
  growAt?: number;
  /**
   * "card": a real photo, unaltered, in a rounded frame in the top half (the speaker moves to the bottom half, as with
   * the app panels), with a slow Ken Burns pan toward fx/fy; w and h are the frame's size as fractions of the frame.
   * "roll": photos (row) in a camera-roll strip that scrolls up beside the speaker; the one at the middle gets a gold ring.
   */
  speed?: number;
  /** "launch": at full strength from its first frame (the frame-1 hook / thumbnail), no settle */
  still?: boolean;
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
  if (s.kind === "chapter" && s.fromText) return <ChapterMorph s={s} />;
  if (s.kind === "polaroid") return <Polaroid s={s} />;
  if (s.kind === "photo") return <PhotoCut s={s} />;
  if (s.kind === "wordmark") return <Wordmark s={s} />;
  if (s.kind === "bars") return <ClimbBars s={s} />;
  if (s.kind === "card") return <PhotoCard s={s} />;
  if (s.kind === "roll") return <CameraRoll s={s} />;
  if (s.kind === "shade") {
    // a soft navy shade from the top edge down to y, so titles over a bright wall read on the first frame
    const len = (s.until - s.at) * fps;
    return (
      <div
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          top: 0,
          height: s.y * L.height,
          opacity: 1 - prog(f, len - 8, len),
          background: "linear-gradient(180deg, rgb(10 18 40 / 0.62), rgb(10 18 40 / 0.38) 55%, rgb(10 18 40 / 0))",
        }}
      />
    );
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
          transform: s.still ? "translate(-50%, -50%)" : `translate(-50%, -50%) scale(${0.85 + 0.15 * inn})`,
          opacity: (s.still ? 1 : 0.7 + 0.3 * clamp(f / 4)) * (1 - out),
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

/** The chapter pill morphing from the chapter before: its label rolls up into the next one, the pill eases to the new
 * width, and the next gold segment fills. One continuous object through the video instead of a new pill each time. */
function ChapterMorph({ s }: { s: ReelSticker }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = useLayout();
  const len = (s.until - s.at) * fps;
  const n = s.parts ?? 3;
  const part = s.part ?? 2;
  const inn = spring({ frame: f, fps, config: { damping: 14, stiffness: 200, mass: 0.6 } });
  const out = prog(f, len - 6, len);
  const roll = prog(f, 9, 21, easeInOut);
  const fill = prog(f, 17, 36);
  const fs = 30 * L.u;
  const segs = n * 92 * L.u + (n - 1) * 8 * L.u;
  const est = (t: string) => Math.max(segs, (t.length + 6) * fs * 0.8);
  const w = est(s.fromText ?? "") + (est(s.text ?? "") - est(s.fromText ?? "")) * roll + 52 * L.u;
  const line = (p: number, t: string, y: number, o: number) => (
    <div
      style={{
        position: "absolute",
        left: 0,
        right: 0,
        top: 0,
        textAlign: "center",
        transform: `translateY(${y}px)`,
        opacity: o,
        fontFamily: F.ui,
        fontWeight: 600,
        fontSize: fs,
        lineHeight: `${fs * 1.3}px`,
        letterSpacing: "0.14em",
        color: "#fdf8ee",
        whiteSpace: "nowrap",
      }}
    >
      <span style={{ color: GOLD }}>
        {p}/{n}
      </span>{" "}
      · {t.toUpperCase()}
    </div>
  );
  return (
    <div
      style={{
        position: "absolute",
        left: s.x * L.width,
        top: s.y * L.height,
        width: w,
        transform: `translate(-50%, -50%) translateY(${(1 - inn) * -30 * L.u}px)`,
        opacity: clamp(f / 5) * (1 - out),
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 10 * L.u,
        padding: `${14 * L.u}px 0`,
        borderRadius: 22 * L.u,
        background: "rgb(19 33 61 / 0.82)",
        boxShadow: "0 12px 30px rgb(0 0 0 / 0.3)",
      }}
    >
      <div style={{ position: "relative", width: "100%", height: fs * 1.3, overflow: "hidden" }}>
        {line(part - 1, s.fromText ?? "", -roll * fs * 1.3, 1 - roll)}
        {line(part, s.text ?? "", (1 - roll) * fs * 1.3, roll)}
      </div>
      <div style={{ display: "flex", gap: 8 * L.u }}>
        {Array.from({ length: n }, (_, i) => {
          const k = i + 1 < part ? 1 : i + 1 === part ? fill : 0;
          return (
            <div key={i} style={{ width: 92 * L.u, height: 8 * L.u, borderRadius: 4 * L.u, background: "rgb(255 255 255 / 0.22)", overflow: "hidden" }}>
              <div style={{ width: `${k * 100}%`, height: "100%", background: GOLD }} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** How a print comes up: milky white and flat, then the colour and contrast arrive. d: 0 (white) to 1 (developed). */
const developFilter = (d: number) => `brightness(${1 + 0.85 * (1 - d)}) saturate(${0.2 + 0.8 * d}) contrast(${0.72 + 0.28 * d}) sepia(${0.3 * (1 - d)})`;

/** A real photo as a polaroid dropping onto the frame: it falls from above with its shadow wide and soft, lands with a
 * small bounce and settle (the shadow tightens as it touches down), and the photo develops out of white. */
function Polaroid({ s }: { s: ReelSticker }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = useLayout();
  const len = (s.until - s.at) * fps;
  const pw = (s.size ?? 250) * L.u;
  const ph = pw / 0.79;
  const pad = pw * 0.065;
  const land = spring({ frame: f, fps, config: { damping: 11, stiffness: 150, mass: 0.8 } });
  const air = clamp(1 - land);
  const dir = s.x < 0.5 ? -1 : 1;
  const dev = prog(f, 4, 4 + 1.4 * fps);
  const out = prog(f, len - 5, len);
  const sway = Math.sin((f / fps) * 1.7 + s.x * 9) * 0.5 * clamp(f / 20);
  return (
    <div
      style={{
        position: "absolute",
        left: s.x * L.width,
        top: s.y * L.height,
        transform: `translate(-50%, -50%) translateY(${(1 - land) * -360 * L.u}px) rotate(${(s.rot ?? 0) + (1 - land) * 10 * dir + sway}deg) scale(${1 + (1 - land) * 0.32})`,
        opacity: clamp(f / 3) * (1 - out),
        padding: `${pad}px ${pad}px ${pw * 0.22}px`,
        background: "#fbfaf5",
        borderRadius: 5 * L.u,
        boxShadow: `0 ${(5 + air * 46) * L.u}px ${(12 + air * 64) * L.u}px rgb(0 0 0 / ${0.44 - 0.24 * air}), 0 ${2 * L.u}px ${3 * L.u}px rgb(0 0 0 / ${0.3 * (1 - air)})`,
      }}
    >
      <div style={{ position: "relative", width: pw, height: ph, overflow: "hidden", background: "#e9e6dd" }}>
        <Img src={staticFile(s.img ?? "")} style={{ width: "100%", height: "100%", objectFit: "cover", filter: developFilter(dev) }} />
        <div style={{ position: "absolute", inset: 0, background: "#f6f3ea", opacity: Math.pow(1 - dev, 1.4) * 0.92 }} />
      </div>
    </div>
  );
}

/** A real photo full screen, under the captions. It can grow out of its polaroid (frame and tilt fall away), come up
 * out of white like a print, and push in with depth: the people (fg cut-out) come closer faster than the room. */
function PhotoCut({ s }: { s: ReelSticker }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = useLayout();
  const W = L.width;
  const H = L.height;
  const len = Math.max(1, (s.until - s.at) * fps);
  const k = clamp(f / len);
  const grow = s.from ? prog(f, 0, 0.42 * fps, easeInOut) : 1;
  const fw = s.from ? s.from.w * W : W;
  const fh = fw / 0.79;
  const cx = s.from ? s.from.x * W : W / 2;
  const cy = s.from ? s.from.y * H : H / 2;
  const rw = fw + (W - fw) * grow;
  const rh = fh + (H - fh) * grow;
  const x = cx + (W / 2 - cx) * grow - rw / 2;
  const y = cy + (H / 2 - cy) * grow - rh / 2;
  const rot = (s.from?.rot ?? 0) * (1 - grow);
  const pad = fw * 0.065 * (1 - grow);
  const dev = s.develop ? prog(f, 0, 0.45 * fps) : 1;
  const sb = 1.02 + 0.045 * k;
  const sf = 1.02 + 0.11 * k;
  const origin = `${(s.fx ?? 0.5) * 100}% ${(s.fy ?? 0.55) * 100}%`;
  const layer: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover", transformOrigin: origin };
  return (
    <div
      style={{
        position: "absolute",
        left: x - pad,
        top: y - pad,
        padding: `${pad}px ${pad}px ${pad * 3.4}px`,
        background: grow < 1 ? "#fbfaf5" : "transparent",
        transform: `rotate(${rot}deg)`,
        boxShadow: grow < 1 ? `0 ${20 * L.u}px ${60 * L.u}px rgb(0 0 0 / ${0.45 * (1 - grow)})` : "none",
      }}
    >
      <div style={{ position: "relative", width: rw, height: rh, overflow: "hidden", background: "#111" }}>
        <Img src={staticFile(s.img ?? "")} style={{ ...layer, transform: `scale(${sb})`, filter: developFilter(dev) }} />
        {s.fg && <Img src={staticFile(s.fg)} style={{ ...layer, transform: `scale(${sf})`, filter: developFilter(dev) }} />}
        <div
          style={{ position: "absolute", inset: 0, background: "radial-gradient(ellipse 80% 65% at 50% 45%, rgb(0 0 0 / 0) 55%, rgb(8 14 30 / 0.42) 100%)" }}
        />
        {s.develop && <div style={{ position: "absolute", inset: 0, background: "#fffdf6", opacity: Math.pow(1 - dev, 1.3) }} />}
      </div>
    </div>
  );
}

/** A name set like a shop's sign: letters arrive one by one out of a soft blur while the tracking tightens, then a
 * thin gold rule draws out from the middle underneath. */
function Wordmark({ s }: { s: ReelSticker }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = useLayout();
  const len = (s.until - s.at) * fps;
  const size = (s.size ?? 120) * L.u;
  const track = 0.62 - 0.27 * prog(f, 0, 0.75 * fps);
  const rule = prog(f, 9, 24);
  const out = prog(f, len - 6, len);
  const letters = (s.text ?? "").split("");
  return (
    <div
      style={{
        position: "absolute",
        left: s.x * L.width,
        top: s.y * L.height,
        transform: `translate(-50%, -50%) translateY(${-out * 20 * L.u}px)`,
        opacity: 1 - out,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        whiteSpace: "nowrap",
      }}
    >
      <div
        style={{
          fontFamily: F.display,
          fontWeight: 600,
          fontSize: size,
          lineHeight: 1,
          letterSpacing: `${track}em`,
          paddingLeft: `${track}em`,
          color: "#fdf8ee",
          textShadow: `0 ${4 * L.u}px ${26 * L.u}px rgb(10 20 45 / 0.75), 0 0 ${2 * L.u}px rgb(10 20 45 / 0.5)`,
        }}
      >
        {letters.map((c, i) => {
          const a = prog(f, i * 2.2, i * 2.2 + 9);
          return (
            <span
              key={i}
              style={{ display: "inline-block", opacity: a, filter: `blur(${(1 - a) * 9 * L.u}px)`, transform: `translateY(${(1 - a) * 22 * L.u}px)` }}
            >
              {c}
            </span>
          );
        })}
      </div>
      <div
        style={{
          marginTop: 18 * L.u,
          width: `${rule * 78}%`,
          height: 3 * L.u,
          background: GOLD,
          boxShadow: `0 0 ${12 * L.u}px rgb(255 215 122 / 0.85)`,
          borderRadius: 2 * L.u,
        }}
      />
    </div>
  );
}

/** "Outreach: going up" as the pixel world would draw it: gold pixel bars on the app's navy, climbing block by block
 * on the spoken "going up", a pixel arrow riding the tallest one, and a small gold burst when it tops out. */
function ClimbBars({ s }: { s: ReelSticker }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = useLayout();
  const len = (s.until - s.at) * fps;
  const inn = spring({ frame: f, fps, config: { damping: 13, stiffness: 210, mass: 0.6 } });
  const out = prog(f, len - 6, len);
  const B = 18 * L.u;
  const gap = 5 * L.u;
  const start = [1, 2, 1, 2, 2, 3];
  const goal = [2, 3, 3, 4, 6, 8];
  const g = (s.growAt ?? 0.8) * fps;
  const first = (i: number) => g + i * 3;
  const blocksOf = (i: number) => start[i] + Math.floor(clamp((f - first(i)) / 2.2, 0, goal[i] - start[i]));
  const topAt = first(5) + (goal[5] - start[5]) * 2.2;
  const tall = blocksOf(5);
  const arrow = ["..#..", ".###.", "#####", "..#..", "..#.."];
  return (
    <div
      style={{
        position: "absolute",
        left: s.x * L.width,
        top: s.y * L.height,
        transform: `translate(-50%, -50%) scale(${(0.85 + 0.15 * inn) * (1 - out * 0.1)})`,
        opacity: clamp(f / 4) * (1 - out),
        padding: `${20 * L.u}px ${28 * L.u}px ${22 * L.u}px`,
        borderRadius: 26 * L.u,
        background: "rgb(19 33 61 / 0.86)",
        boxShadow: "0 16px 40px rgb(0 0 0 / 0.35)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 16 * L.u,
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 12 * L.u, whiteSpace: "nowrap" }}>
        <PixelIcon emoji="📞" size={46 * L.u} />
        <span style={{ fontFamily: F.ui, fontWeight: 600, fontSize: 32 * L.u, letterSpacing: "0.14em", color: "#fdf8ee" }}>OUTREACH</span>
        <span style={{ fontFamily: F.display, fontWeight: 700, fontSize: 38 * L.u, color: GOLD }}>going up</span>
      </div>
      <div style={{ position: "relative", display: "flex", alignItems: "flex-end", gap: 12 * L.u, height: 8 * (B + gap) + 6 * (B / 3 + 1) }}>
        {goal.map((_, i) => {
          const nb = blocksOf(i);
          return (
            <div key={i} style={{ display: "flex", flexDirection: "column-reverse", gap }}>
              {Array.from({ length: nb }, (_, j) => {
                const born = j < start[i] ? 0 : first(i) + (j - start[i] + 1) * 2.2;
                const pop = j < start[i] ? clamp(f / 6) : clamp((f - born + 2.2) / 3);
                return (
                  <div
                    key={j}
                    style={{
                      width: B * 1.6,
                      height: B,
                      background: GOLD,
                      boxShadow: `inset 0 ${-4 * L.u}px 0 #d9a24a, inset 0 ${3 * L.u}px 0 #fff1c4`,
                      transform: `scale(${0.6 + 0.4 * pop})`,
                      opacity: pop,
                    }}
                  />
                );
              })}
            </div>
          );
        })}
        <div
          style={{
            position: "absolute",
            right: (B * 1.6 - (B / 3) * 5) / 2,
            bottom: tall * (B + gap) + 6 * L.u,
            display: "grid",
            gridTemplateColumns: `repeat(5, ${B / 3}px)`,
            gap: 1,
            opacity: clamp((f - g) / 4),
          }}
        >
          {arrow
            .join("")
            .split("")
            .map((c, i) => (
              <div key={i} style={{ width: B / 3, height: B / 3, background: c === "#" ? "#fff4cf" : "transparent" }} />
            ))}
        </div>
        {f >= topAt && (
          <Burst
            at={topAt}
            x={6 * B * 1.6 + 5 * 12 * L.u - B * 0.8}
            y={8 * (B + gap) + 6 * (B / 3 + 1) - tall * (B + gap)}
            n={18}
            size={8 * L.u}
            spread={0.5 * L.u}
            gravity={0.4 * L.u}
          />
        )}
      </div>
    </div>
  );
}

/** A real photo (unaltered) in a rounded frame in the top half of a split screen: it slides down like the app panels,
 * can come up out of white, and pans slowly inside its frame (Ken Burns). Leaves by sliding back up. */
function PhotoCard({ s }: { s: ReelSticker }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = useLayout();
  const len = (s.until - s.at) * fps;
  const w = (s.w ?? 0.86) * L.width;
  const h = (s.h ?? 0.32) * L.height;
  const k = clamp(f / len);
  // it appears only once the split has moved the speaker's face to the bottom half, and is gone before it moves back,
  // so the photo never passes over their face
  const inn = easeInOut(clamp((f - 0.2 * fps) / (0.14 * fps)));
  const out = easeInOut(clamp((f - (len - 0.3 * fps)) / (0.12 * fps)));
  const dev = s.develop ? prog(f, 0.2 * fps, 0.2 * fps + 0.9 * fps) : 1;
  const top = s.y * L.height - h / 2;
  const sc = 1.03 + 0.09 * k;
  const fx = s.fx ?? 0.5;
  const fy = s.fy ?? 0.5;
  return (
    <div
      style={{
        position: "absolute",
        left: (L.width - w) / 2,
        top,
        width: w,
        height: h,
        transform: `translateY(${(1 - inn) * -24 * L.u}px) scale(${0.97 + 0.03 * inn})`,
        opacity: inn * (1 - out),
        borderRadius: 40 * L.u,
        overflow: "hidden",
        boxShadow: "0 24px 70px rgb(0 0 0 / 0.5), 0 0 0 3px rgb(255 255 255 / 0.85)",
        background: "#0a0e1c",
      }}
    >
      <Img
        src={staticFile(s.img ?? "")}
        style={{
          position: "absolute",
          inset: 0,
          width: "100%",
          height: "100%",
          objectFit: "cover",
          objectPosition: `${fx * 100}% ${fy * 100}%`,
          transformOrigin: `${fx * 100}% ${fy * 100}%`,
          transform: `scale(${sc}) translate(${(0.5 - fx) * 2.5 * k}%, ${(0.5 - fy) * 2.5 * k}%)`,
          filter: s.develop ? developFilter(dev) : undefined,
        }}
      />
      {s.develop && <div style={{ position: "absolute", inset: 0, background: "#f6f3ea", opacity: Math.pow(1 - dev, 1.4) * 0.92 }} />}
    </div>
  );
}

/** Real photos (unaltered) in a camera-roll strip beside the speaker: it slides in from the edge, scrolls up gently,
 * and the photo crossing the middle gets a thin gold ring, like a selection. */
function CameraRoll({ s }: { s: ReelSticker }) {
  const f = useCurrentFrame();
  const { fps } = useVideoConfig();
  const L = useLayout();
  const len = (s.until - s.at) * fps;
  const imgs = s.row ?? [];
  const W = (s.w ?? 0.24) * L.width;
  const H = (s.h ?? 0.4) * L.height;
  const pad = 14 * L.u;
  const tw = W - pad * 2;
  const th = tw * 1.18;
  const gap = 14 * L.u;
  const step = th + gap;
  const inn = easeInOut(clamp(f / (0.35 * fps)));
  const out = easeInOut(clamp((f - (len - 0.3 * fps)) / (0.3 * fps)));
  const side = s.x > 0.5 ? 1 : -1;
  const scroll = (f / fps) * (s.speed ?? 0.55) * step;
  const total = imgs.length * step;
  const mid = H / 2;
  return (
    <div
      style={{
        position: "absolute",
        left: s.x * L.width - W / 2,
        top: s.y * L.height - H / 2,
        width: W,
        height: H,
        transform: `translateX(${side * (1 - inn + out) * (W + 60 * L.u)}px)`,
        borderRadius: 30 * L.u,
        overflow: "hidden",
        background: "rgb(19 33 61 / 0.62)",
        boxShadow: "0 16px 40px rgb(0 0 0 / 0.35)",
        WebkitMaskImage: "linear-gradient(180deg, transparent 0, #000 12%, #000 88%, transparent 100%)",
      }}
    >
      {Array.from({ length: imgs.length * 3 }, (_, j) => {
        const y = pad + j * step - (scroll % total);
        if (y < -step || y > H + step) return null;
        const c = y + th / 2;
        const near = clamp(1 - Math.abs(c - mid) / (step * 0.55));
        return (
          <div
            key={j}
            style={{
              position: "absolute",
              left: pad,
              top: y,
              width: tw,
              height: th,
              borderRadius: 14 * L.u,
              overflow: "hidden",
              transform: `scale(${0.94 + 0.06 * near})`,
              boxShadow: `0 0 0 ${3 * L.u * near}px ${GOLD}, 0 0 ${16 * L.u * near}px rgb(255 215 122 / ${0.6 * near})`,
            }}
          >
            <Img src={staticFile(imgs[j % imgs.length])} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
          </div>
        );
      })}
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
