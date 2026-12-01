import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { BrandOutro, F, prog, useLayout } from "../kit";

/**
 * A reel cut from real phone footage (reel/ingest.py -> reel/cut.py -> this). Everything comes from an edit file:
 * the cuts in order, the spoken words (re-timed onto the edit, so captions are what people actually said), a hook line
 * for the first seconds, optional real app clips laid over the footage, and the LifeFlow sign-off.
 */
export type ReelWord = { w: string; s: number; e: number };
export type ReelCut = { file: string; from: number; to: number; zoom?: number; y?: number; gain?: number };
export type ReelEdit = {
  id: string;
  hook?: { text: string; gold?: string; until?: number };
  cuts: ReelCut[];
  words: ReelWord[];
  /** words to set in gold whenever they are spoken (the point of the line) */
  keywords?: string[];
  /** real app clips (public/captures/... or public/reel/...), placed on the edit timeline in seconds */
  overlays?: { file: string; at: number; until: number; from?: number; label?: string }[];
  /** small text tags, e.g. a name or a place, on the edit timeline */
  tags?: { text: string; at: number; until: number }[];
  music?: { file: string; gain?: number; from?: number };
  outro?: { line: string; gold?: string; seconds?: number; minute?: number } | null;
};

export const reelSeconds = (e: ReelEdit) => e.cuts.reduce((a, c) => a + (c.to - c.from), 0) + (e.outro ? (e.outro.seconds ?? 3) : 0);

const GOLD = "#ffd77a";
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9']/g, "");

function Captions({ words, keywords }: { words: ReelWord[]; keywords: Set<string> }) {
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
      style={{ position: "absolute", left: L.safe.side, right: L.safe.side, top: L.height * 0.62, textAlign: "center", transform: `scale(${0.9 + 0.1 * pop})` }}
    >
      <span style={{ fontFamily: F.ui, fontWeight: 700, fontSize: 74 * L.u, lineHeight: 1.12 }}>
        {g.map((w, i) => {
          const on = t >= w.s && t < w.e + 0.05;
          const key = keywords.has(norm(w.w));
          return (
            <span
              key={i}
              style={{
                color: key ? GOLD : "#fff",
                opacity: t >= w.s - 0.02 ? 1 : 0.55,
                WebkitTextStroke: `${9 * L.u}px #0a0e1c`,
                paintOrder: "stroke fill",
                display: "inline-block",
                transform: on ? "translateY(-4%)" : "none",
                margin: `0 ${10 * L.u}px`,
              }}
            >
              {w.w.replace(/[,]$/, "")}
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
  const out = prog(f, (until - 0.3) * L.fps, until * L.fps);
  if (f / L.fps > until) return null;
  return (
    <div style={{ position: "absolute", left: L.safe.side, right: L.safe.side, top: L.safe.top + 40 * L.u, textAlign: "center", opacity: 1 - out }}>
      <span
        style={{
          fontFamily: F.mission,
          fontStretch: "80%",
          fontWeight: 800,
          fontSize: 96 * L.u,
          lineHeight: 1.02,
          color: "#fff",
          WebkitTextStroke: `${10 * L.u}px #0a0e1c`,
          paintOrder: "stroke fill",
        }}
      >
        {text.split(" ").map((w, i) => (
          <span key={i} style={{ color: gold && w.replace(/[^\w']/g, "") === gold.replace(/[^\w']/g, "") ? GOLD : "#fff" }}>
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
        left: L.safe.side,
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

/** A real app clip as a floating phone card over the footage. */
function AppCard({ file, from = 0, label }: { file: string; from?: number; label?: string }) {
  const f = useCurrentFrame();
  const L = useLayout();
  const a = prog(f, 0, 8);
  const w = L.width * 0.56;
  return (
    <div
      style={{
        position: "absolute",
        left: (L.width - w) / 2,
        top: L.height * 0.13,
        width: w,
        opacity: a,
        transform: `translateY(${(1 - a) * 60 * L.u}px) scale(${0.94 + 0.06 * a})`,
      }}
    >
      <div
        style={{
          borderRadius: 44 * L.u,
          overflow: "hidden",
          border: `${10 * L.u}px solid #0a0e1c`,
          boxShadow: "0 30px 80px rgb(0 0 0 / 0.55)",
          aspectRatio: "9 / 19.5",
          background: "#000",
        }}
      >
        <OffthreadVideo src={staticFile(file)} startFrom={Math.round(from * L.fps)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </div>
      {label && (
        <div
          style={{
            marginTop: 14 * L.u,
            textAlign: "center",
            fontFamily: F.hud,
            fontWeight: 600,
            fontSize: 28 * L.u,
            color: "#fff",
            letterSpacing: "0.1em",
            textShadow: "0 2px 10px rgb(0 0 0 / 0.8)",
          }}
        >
          {label}
        </div>
      )}
    </div>
  );
}

export function Reel({ edit }: { edit: ReelEdit }) {
  const { fps } = useVideoConfig();
  const fr = (s: number) => Math.round(s * fps);
  let at = 0;
  const body = edit.cuts.reduce((a, c) => a + (c.to - c.from), 0);
  const keywords = new Set((edit.keywords ?? []).map(norm));
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {edit.cuts.map((c, i) => {
        const start = at;
        at += c.to - c.from;
        return (
          <Sequence key={i} from={fr(start)} durationInFrames={fr(c.to - c.from)}>
            <AbsoluteFill style={{ transform: `scale(${c.zoom ?? 1})`, transformOrigin: `50% ${c.y ?? 40}%` }}>
              <OffthreadVideo
                src={staticFile(c.file)}
                startFrom={fr(c.from)}
                volume={c.gain ?? 1}
                style={{ width: "100%", height: "100%", objectFit: "cover" }}
              />
            </AbsoluteFill>
          </Sequence>
        );
      })}
      {(edit.overlays ?? []).map((o, i) => (
        <Sequence key={`o${i}`} from={fr(o.at)} durationInFrames={fr(o.until - o.at)}>
          <AppCard file={o.file} from={o.from} label={o.label} />
        </Sequence>
      ))}
      {(edit.tags ?? []).map((t, i) => (
        <Sequence key={`t${i}`} from={fr(t.at)} durationInFrames={fr(t.until - t.at)}>
          <Tag text={t.text} />
        </Sequence>
      ))}
      <Sequence durationInFrames={fr(body)}>
        <Captions words={edit.words} keywords={keywords} />
        {edit.hook && <Hook text={edit.hook.text} gold={edit.hook.gold} until={edit.hook.until ?? 2.6} />}
      </Sequence>
      {edit.music && <Audio src={staticFile(edit.music.file)} startFrom={fr(edit.music.from ?? 0)} volume={edit.music.gain ?? 0.12} />}
      {edit.outro && (
        <Sequence from={fr(body)} durationInFrames={fr(edit.outro.seconds ?? 3)}>
          <BrandOutro line={edit.outro.line} gold={edit.outro.gold} minute={edit.outro.minute ?? 21 * 60} />
        </Sequence>
      )}
    </AbsoluteFill>
  );
}
