"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { cn } from "@/lib/utils";
import { estimateSeconds, formatLength, speak, waveform, type Playback } from "./speech";

/** Whether the person asked for less motion (the waveform then holds still; playback still works). */
function reducedMotion(): boolean {
  try {
    return matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** One message's playback: starts only from a tap, stops on a second tap or when another note starts. */
export function usePlay(text: string) {
  const [playing, setPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const ref = useRef<Playback | null>(null);
  useEffect(() => () => ref.current?.stop(), []);
  const toggle = useCallback(() => {
    if (ref.current) {
      ref.current.stop();
      return;
    }
    const still = reducedMotion();
    setPlaying(true);
    setProgress(0);
    ref.current = speak(text, {
      onProgress: (p) => {
        if (!still) setProgress(p);
      },
      onEnd: () => {
        ref.current = null;
        setPlaying(false);
        setProgress(0);
      },
    });
  }, [text]);
  return { playing, progress, toggle };
}

/** The round play button (44 px at least), with what it does in words for a screen reader. */
export function PlayButton({ playing, onClick, label, className }: { playing: boolean; onClick: () => void; label: string; className?: string }) {
  return (
    <button
      type="button"
      className={cn("hq-play", className)}
      onClick={onClick}
      aria-pressed={playing}
      aria-label={playing ? `Stop ${label}` : `Play ${label}`}
    >
      <PixelIcon name={playing ? "pause" : "play"} className="h-4 w-4" />
    </button>
  );
}

/** A voice note's waveform: bars seeded from the message id, filled as the words are read (transform and opacity only). */
export function Waveform({ seed, progress, bars = 24 }: { seed: string; progress: number; bars?: number }) {
  const heights = waveform(seed, bars);
  return (
    <span className="hq-wave" aria-hidden>
      {heights.map((h, i) => (
        <span key={i} className="hq-bar" data-on={i / bars < progress ? "" : undefined} style={{ transform: `scaleY(${h})` }} />
      ))}
    </span>
  );
}

export const lengthOf = (text: string) => formatLength(estimateSeconds(text));
