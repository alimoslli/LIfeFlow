"use client";
import { PixelIcon } from "@/components/pixel/pixel-icon";
import { lengthOf, PlayButton, usePlay, Waveform } from "./play";

/** "Hear the catch-up": the COO's latest summary, read aloud by the phone only when he taps play. */
export function CatchUp({ body, id }: { body: string; id: string }) {
  const { playing, progress, toggle } = usePlay(body);
  return (
    <section className="hq-card hq-catchup" aria-labelledby="catchup-title">
      <div className="hq-catchup-top">
        <PlayButton playing={playing} onClick={toggle} label="the catch-up" className="hq-play-big" />
        <div className="min-w-0 flex-1">
          <h2 id="catchup-title" className="hq-h2">
            Hear the catch-up
          </h2>
          <p className="hq-small flex items-center gap-1.5">
            <PixelIcon name="flag" className="h-4 w-4" />
            COO · {lengthOf(body)}
          </p>
        </div>
        <span className="max-sm:hidden">
          <Waveform seed={id} progress={progress} bars={14} />
        </span>
      </div>
      <p className="hq-body mt-3">{body}</p>
    </section>
  );
}
