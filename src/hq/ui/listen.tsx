"use client";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { lengthOf, usePlay } from "./play";

/** "Listen": the COO's latest catch-up read aloud by the phone, only when he taps it (nothing plays on its own). */
export function Listen({ body }: { body: string }) {
  const { playing, toggle } = usePlay(body);
  return (
    <button type="button" className="hq-listen" onClick={toggle} aria-pressed={playing} data-testid="listen">
      <PixelIcon name={playing ? "pause" : "play"} className="h-4 w-4" />
      <span>{playing ? "Stop" : "Listen"}</span>
      <span className="hq-listen-len">{lengthOf(body)}</span>
    </button>
  );
}
