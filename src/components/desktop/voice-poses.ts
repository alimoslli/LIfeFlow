import type { VoicePhase } from "@/components/jarvis/voice-call";

/** The call is over after this long with nothing said by either side (the bubble is the chat again). */
export const VOICE_SILENCE_MS = 45_000;

/**
 * How open the skyling's mouth is for the loudness of the voice being played (0 closed to 3 wide). Pure, so it is tested. With
 * reduced motion only two still frames are used (closed and open), so the mouth never flutters.
 */
export function mouthFrame(level: number, reduced: boolean): number {
  const f = level < 0.02 ? 0 : level < 0.06 ? 1 : level < 0.14 ? 2 : 3;
  return reduced ? (f === 0 ? 0 : 2) : f;
}

/** The skyling's pose for what the call is doing: it listens while you speak and while it waits, thinks while it works, talks while it speaks. */
export function poseForPhase(phase: VoicePhase): "listen" | "think" | "talk" | null {
  if (phase === "speaking") return "talk";
  if (phase === "thinking" || phase === "connecting") return "think";
  if (phase === "listening" || phase === "hearing") return "listen";
  return null;
}
