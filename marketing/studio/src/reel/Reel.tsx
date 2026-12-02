import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BrandOutro, F, clamp, easeInOut, prog, useLayout } from "../kit";
import { BoldCaptions, LaunchCaptions, Sticker, kickAt, type ReelKick, type ReelSticker } from "./extras";

/**
 * A reel cut from real phone footage (reel/ingest.py -> reel/cut.py -> this). Everything comes from an edit file:
 * the cuts in order, the spoken words (re-timed onto the edit, so captions are what people actually said), a hook line
 * for the first seconds, real app clips, sound effects and the LifeFlow sign-off.
 *
 * Framing: when a cut knows where the face is (fx, fy in source pixels, found by cut.py), the footage is scaled by
 * `zoom` (drifting to `zoomTo`) and moved so the face sits at FACE_Y; the frame always stays covered.
 * App clips play as a split screen: the real app on top, the speaker below, the caption on the seam.
 */
export type ReelWord = { w: string; s: number; e: number };
export type ReelCut = { file: string; from: number; to: number; zoom?: number; zoomTo?: number; fx?: number; fy?: number; y?: number; gain?: number };
/** shift: how far down the screen recording the panel looks (0 = its top, 0.3 = 30% down), so the part that proves the line shows */
export type ReelOverlay = { file: string; at: number; until: number; from?: number; label?: string; shift?: number };
export type ReelEdit = {
  id: string;
  hook?: { text: string; gold?: string; until?: number };
  cuts: ReelCut[];
  words: ReelWord[];
  /** words to set in gold whenever they are spoken (the point of the line) */
  keywords?: string[];
  /** real app clips (public/captures/...), shown as a split screen on the edit timeline, in seconds */
  overlays?: ReelOverlay[];
  /** small text tags, e.g. a name or a place, on the edit timeline */
  tags?: { text: string; at: number; until: number }[];
  /** sound effects (public/audio/...) on the edit timeline */
  sfx?: { file: string; at: number; gain?: number }[];
  music?: { file: string; gain?: number; from?: number };
  /** pop-in titles, logos, emoji chips and stamps (extras.tsx) */
  stickers?: ReelSticker[];
  /** zoom punches with a little shake, on beats */
  kicks?: ReelKick[];
  /** "bold": the short-form style (1 to 3 upper-case words); "plain": the first style */
  captionStyle?: "bold" | "plain" | "launch";
  /** a warm/cool film grade and vignette on the footage (the campfire and pier look) */
  grade?: boolean;
  /** no captions before this time (when the opening titles say the words) */
  captionsFrom?: number;
  outro?: { line: string; gold?: string; seconds?: number; minute?: number } | null;
};

export const reelSeconds = (e: ReelEdit) => e.cuts.reduce((a, c) => a + (c.to - c.from), 0) + (e.outro ? (e.outro.seconds ?? 3) : 0);

const GOLD = "#ffd77a";
const INK = "#0a0e1c";
const SRC_W = 1080;
const SRC_H = 1920;
/** where the face sits: full frame, and in the lower half of a split screen */
const FACE_Y = 0.36;
const SPLIT = 0.5;
const SPLIT_FACE_Y = 0.7;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9']/g, "");

/** translate + scale that puts (fx, fy) at (W/2, H*faceY), clamped so the footage still covers the frame */
function frameOn(fx: number, fy: number, z: number, W: number, H: number, faceY: number) {
  const s = (W / SRC_W) * z;
  const tx = clamp(W / 2 - fx * s, W - SRC_W * s, 0);
  const ty = clamp(H * faceY - fy * s, H - SRC_H * s, 0);
  return { tx, ty, s };
}

function Footage({ cut, split }: { cut: ReelCut; split: number }) {
  const f = useCurrentFrame();
  const L = useLayout();
  const len = (cut.to - cut.from) * L.fps;
  const z0 = cut.zoom ?? 1;
  const z = z0 + ((cut.zoomTo ?? z0) - z0) * clamp(f / len);
  let style: React.CSSProperties;
  if (cut.fx !== undefined && cut.fy !== undefined) {
    const a = frameOn(cut.fx, cut.fy, z, L.width, L.height, FACE_Y);
    const b = frameOn(cut.fx, cut.fy, Math.max(z, 1.25), L.width, L.height, SPLIT_FACE_Y);
    const k = easeInOut(split);
    const tx = a.tx + (b.tx - a.tx) * k;
    const ty = a.ty + (b.ty - a.ty) * k;
    const s = a.s + (b.s - a.s) * k;
    style = {
      position: "absolute",
      left: 0,
      top: 0,
      width: SRC_W,
      height: SRC_H,
      transformOrigin: "0 0",
      transform: `translate(${tx}px, ${ty}px) scale(${s})`,
    };
  } else {
    style = { position: "absolute", inset: 0, transform: `scale(${z})`, transformOrigin: `50% ${cut.y ?? 40}%` };
  }
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <div style={style}>
        <OffthreadVideo
          src={staticFile(cut.file)}
          startFrom={Math.round(cut.from * L.fps)}
          volume={cut.gain ?? 1}
          style={{ width: "100%", height: "100%", objectFit: "cover" }}
        />
      </div>
    </AbsoluteFill>
  );
}

function Captions({ words, keywords, top }: { words: ReelWord[]; keywords: Set<string>; top: number }) {
  const f = useCurrentFrame();
  const L = useLayout();
  const t = f / L.fps;
  // short groups (max 3 words, break on punctuation or a pause) so a phone viewer reads them in one glance
  const groups: ReelWord[][] = [];
  let cur: ReelWord[] = [];
  for (const w of words) {
    const prev = cur[cur.length - 1];
    if (cur.length && (cur.length === 3 || /[.?!,]$/.test(prev.w) || w.s - prev.e > 0.35)) (groups.push(cur), (cur = []));
    cur.push(w);
  }
  if (cur.length) groups.push(cur);
  const g = groups.find((g, i) => t >= g[0].s - 0.04 && t < Math.min(g[g.length - 1].e + 0.3, groups[i + 1]?.[0].s ?? Infinity));
  if (!g) return null;
  const pop = prog(f, (g[0].s - 0.04) * L.fps, (g[0].s + 0.08) * L.fps);
  return (
    <div
      style={{
        position: "absolute",
        left: L.safe.side * 0.6,
        right: L.safe.side * 0.6,
        top,
        transform: `translateY(-50%) scale(${0.88 + 0.12 * pop})`,
        textAlign: "center",
      }}
    >
      <span style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 76 * L.u, lineHeight: 1.1 }}>
        {g.map((w, i) => {
          const on = t >= w.s && t < w.e + 0.05;
          const key = keywords.has(norm(w.w));
          return (
            <span
              key={i}
              style={{
                color: key ? GOLD : "#fff",
                opacity: t >= w.s - 0.02 ? 1 : 0.5,
                WebkitTextStroke: `${10 * L.u}px ${INK}`,
                paintOrder: "stroke fill",
                display: "inline-block",
                transform: on ? "scale(1.08)" : "none",
                margin: `0 ${10 * L.u}px`,
              }}
            >
              {w.w.replace(/,$/, "")}
            </span>
          );
        })}
      </span>
    </div>
  );
}

function Hook({ text, gold, until }: { text: string; gold?: string; until: number }) {
  const f = useCurrentFrame();
  const L = useLayout();
  if (f / L.fps > until) return null;
  // readable on the very first frame (the thumbnail and the swipe-in): no entrance, just a slight settle
  const inn = 0.6 + 0.4 * prog(f, 0, 8);
  const out = prog(f, (until - 0.25) * L.fps, until * L.fps);
  const goldW = new Set((gold ?? "").split(" ").map(norm));
  return (
    <div
      style={{
        position: "absolute",
        left: L.safe.side * 0.6,
        right: L.safe.side * 0.6,
        top: L.safe.top * 0.85,
        textAlign: "center",
        opacity: 1 - out,
        transform: `scale(${1.06 - 0.06 * inn})`,
      }}
    >
      <span
        style={{
          fontFamily: F.mission,
          fontStretch: "78%",
          fontWeight: 800,
          fontSize: 104 * L.u,
          lineHeight: 1.0,
          color: "#fff",
          WebkitTextStroke: `${12 * L.u}px ${INK}`,
          paintOrder: "stroke fill",
        }}
      >
        {text.split(" ").map((w, i) => (
          <span key={i} style={{ color: goldW.has(norm(w)) ? GOLD : "#fff" }}>
            {w}{" "}
          </span>
        ))}
      </span>
    </div>
  );
}

function Tag({ text }: { text: string }) {
  const f = useCurrentFrame();
  const L = useLayout();
  const a = prog(f, 0, 6);
  return (
    <div
      style={{
        position: "absolute",
        left: L.safe.side * 0.7,
        top: L.height * 0.5,
        opacity: a,
        transform: `translateX(${(1 - a) * -20 * L.u}px)`,
        fontFamily: F.hud,
        fontWeight: 700,
        fontSize: 34 * L.u,
        letterSpacing: "0.12em",
        color: "#fff",
        padding: `${10 * L.u}px ${18 * L.u}px`,
        background: "rgb(10 14 28 / 0.62)",
        borderLeft: `${6 * L.u}px solid ${GOLD}`,
        borderRadius: 6 * L.u,
      }}
    >
      {text.toUpperCase()}
    </div>
  );
}

/** The real app in the top half of a split screen, sliding down from above. */
function AppPanel({ o, k }: { o: ReelOverlay; k: number }) {
  const f = useCurrentFrame();
  const L = useLayout();
  const w = L.width * 0.8;
  const top = L.safe.top * 0.7;
  const h = L.height * SPLIT - top - 24 * L.u;
  const e = easeInOut(k);
  return (
    <div
      style={{
        position: "absolute",
        left: (L.width - w) / 2,
        top,
        width: w,
        height: h,
        transform: `translateY(${(1 - e) * -(h + top)}px)`,
        borderRadius: 40 * L.u,
        overflow: "hidden",
        boxShadow: "0 24px 70px rgb(0 0 0 / 0.5), 0 0 0 3px rgb(255 255 255 / 0.85)",
        background: "#eef3fb",
      }}
    >
      <OffthreadVideo
        src={staticFile(o.file)}
        startFrom={Math.round((o.from ?? 0) * L.fps)}
        muted
        style={{ width: "100%", height: "auto", display: "block", transform: `translateY(${-(o.shift ?? 0) * 100}%)` }}
      />
      {o.label && (
        <div
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            padding: `${40 * L.u}px 0 ${18 * L.u}px`,
            textAlign: "center",
            fontFamily: F.hud,
            fontWeight: 700,
            fontSize: 30 * L.u,
            letterSpacing: "0.14em",
            color: "#fff",
            background: "linear-gradient(180deg, rgb(10 14 28 / 0), rgb(10 14 28 / 0.75))",
            opacity: prog(f, 6, 14),
          }}
        >
          {o.label.toUpperCase()}
        </div>
      )}
    </div>
  );
}

export function Reel({ edit }: { edit: ReelEdit }) {
  const { fps, height } = useVideoConfig();
  const g = useCurrentFrame();
  const t = g / fps;
  const fr = (s: number) => Math.round(s * fps);
  const body = edit.cuts.reduce((a, c) => a + (c.to - c.from), 0);
  const keywords = new Set((edit.keywords ?? []).map(norm));
  // split-screen windows: back-to-back app clips merge into one window, so the panels swap without leaving the split
  const ovs = edit.overlays ?? [];
  // photo cards (unaltered photos in the top half) split the screen the same way the app panels do
  const splitters = [
    ...ovs,
    ...(edit.stickers ?? []).filter((s) => s.kind === "card").map((s) => ({ file: "", at: s.at + 0.3, until: s.until - 0.3 })),
  ].sort((a, b) => a.at - b.at);
  const wins: { at: number; until: number }[] = [];
  for (const o of splitters) {
    const last = wins[wins.length - 1];
    if (last && o.at - last.until < 0.4) last.until = Math.max(last.until, o.until);
    else wins.push({ at: o.at, until: o.until });
  }
  const env = (w: { at: number; until: number }) => Math.min(clamp((t - w.at + 0.3) / 0.3), clamp((w.until + 0.3 - t) / 0.3));
  const win = wins.find((w) => t >= w.at - 0.3 && t <= w.until + 0.3);
  const split = win ? env(win) : 0;
  // each panel slides in on its own cue and leaves with its window (a later panel covers an earlier one)
  const panelK = (o: ReelOverlay) => {
    const w = wins.find((w) => o.at >= w.at && o.at <= w.until);
    return Math.min(clamp((t - o.at + 0.3) / 0.3), w ? env(w) : 1);
  };
  const kick = kickAt(edit.kicks, t);
  let at = 0;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {edit.cuts.map((c, i) => {
        const start = at;
        at += c.to - c.from;
        return (
          <Sequence key={i} from={fr(start)} durationInFrames={fr(c.to - c.from)}>
            <AbsoluteFill style={{ transform: `translate(${kick.dx}px, ${kick.dy}px) scale(${kick.s})` }}>
              <AbsoluteFill style={edit.grade ? { filter: "contrast(1.07) saturate(1.12) brightness(1.02) sepia(0.05)" } : undefined}>
                <Footage cut={c} split={split} />
              </AbsoluteFill>
            </AbsoluteFill>
          </Sequence>
        );
      })}
      {edit.grade && (
        <AbsoluteFill
          style={{ background: "radial-gradient(ellipse 75% 60% at 50% 42%, rgb(0 0 0 / 0) 55%, rgb(8 14 30 / 0.38) 100%)", mixBlendMode: "multiply" }}
        />
      )}
      {split > 0 && (
        <AbsoluteFill
          style={{ background: `linear-gradient(180deg, rgb(8 12 26 / ${0.92 * easeInOut(split)}) ${SPLIT * 100 - 2}%, rgb(8 12 26 / 0) ${SPLIT * 100 + 6}%)` }}
        />
      )}
      {ovs.map((o, i) => (
        <Sequence key={`o${i}`} from={fr(o.at - 0.3)} durationInFrames={fr(o.until - o.at + 0.6)}>
          <AppPanel o={{ ...o, from: Math.max(0, (o.from ?? 0) - 0.3) }} k={panelK(o)} />
        </Sequence>
      ))}
      {(edit.tags ?? []).map((tg, i) => (
        <Sequence key={`t${i}`} from={fr(tg.at)} durationInFrames={fr(tg.until - tg.at)}>
          <Tag text={tg.text} />
        </Sequence>
      ))}
      {/* full-screen photo cutaways sit under the captions (they stand in for the footage) */}
      {(edit.stickers ?? []).map((st, i) =>
        st.kind === "photo" ? (
          <Sequence key={`p${i}`} from={fr(st.at)} durationInFrames={Math.max(1, fr(st.until - st.at))}>
            <Sticker s={st} />
          </Sequence>
        ) : null,
      )}
      <Sequence durationInFrames={fr(body)}>
        {edit.captionStyle === "launch" ? (
          <LaunchCaptions words={edit.words} from={edit.captionsFrom} top={height * (0.74 + (SPLIT + 0.07 - 0.74) * easeInOut(split))} />
        ) : edit.captionStyle === "bold" ? (
          <BoldCaptions words={edit.words} keywords={keywords} from={edit.captionsFrom} top={height * (0.66 + (SPLIT + 0.07 - 0.66) * easeInOut(split))} />
        ) : (
          <Captions words={edit.words} keywords={keywords} top={height * (0.64 + (SPLIT + 0.065 - 0.64) * easeInOut(split))} />
        )}
        {edit.hook && <Hook text={edit.hook.text} gold={edit.hook.gold} until={edit.hook.until ?? 2.6} />}
      </Sequence>
      {(edit.stickers ?? []).map((st, i) =>
        st.kind === "photo" ? null : (
          <Sequence key={`k${i}`} from={fr(st.at)} durationInFrames={Math.max(1, fr(st.until - st.at))}>
            <Sticker s={st} />
          </Sequence>
        ),
      )}
      {(edit.sfx ?? []).map((s, i) => (
        <Sequence key={`s${i}`} from={fr(s.at)}>
          <Audio src={staticFile(s.file)} volume={s.gain ?? 0.5} />
        </Sequence>
      ))}
      {edit.music && (
        <Audio
          src={staticFile(edit.music.file)}
          startFrom={fr(edit.music.from ?? 0)}
          volume={(f) => (f < fr(body) ? (edit.music?.gain ?? 0.1) : (edit.music?.gain ?? 0.1) * 2.2)}
        />
      )}
      {edit.outro && (
        <Sequence from={fr(body)} durationInFrames={fr(edit.outro.seconds ?? 3)}>
          <BrandOutro line={edit.outro.line} gold={edit.outro.gold} minute={edit.outro.minute ?? 21 * 60} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
}
