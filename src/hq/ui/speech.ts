/**
 * Headquarters' voice (owner, 2026-11-29; VOICE.md 11a and 11b): every team message can be heard, read by the phone's
 * own speech (`speechSynthesis`, free, on the device). Nothing here records, uploads or calls a paid voice, and nothing
 * plays unless a tap calls `speak`. Plain functions first (tested in tests/unit/hq-speech.test.ts), then the small
 * browser wrappers. Every storage read and write is wrapped: a private window or blocked storage still works.
 */

/** About 2.5 words a second, the pace of a calm voice note. */
export const WORDS_PER_SECOND = 2.5;

/** How long the phone takes to read it, in whole seconds (at least 1). The same text gives the same length everywhere. */
export function estimateSeconds(text: string): number {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  if (words === 0) return 0;
  return Math.max(1, Math.round(words / WORDS_PER_SECOND));
}

/** 0:05, 1:12. */
export function formatLength(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** A small, stable hash of a string (FNV-1a), so a message's waveform is the same on every reload and every device. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Bar heights between 0.25 and 1, seeded from the message id: a voice note's look, never a real recording. */
export function waveform(seed: string, bars = 24): number[] {
  let x = hash(seed) || 1;
  const out: number[] = [];
  for (let i = 0; i < bars; i++) {
    // xorshift32
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    const r = (x % 1000) / 1000;
    // a voice swells in the middle and tapers at the ends
    const shape = 0.55 + 0.45 * Math.sin((Math.PI * (i + 0.5)) / bars);
    out.push(Math.round((0.25 + 0.75 * r * shape) * 100) / 100);
  }
  return out;
}

/** The parts of a voice the ranking reads (a real SpeechSynthesisVoice has them all). */
export type VoiceLike = { name: string; lang: string; localService: boolean; default: boolean; voiceURI?: string };

const NATURAL = /(enhanced|premium|siri|natural|neural)/i;
const ROBOTIC = /(compact|espeak|robot|novelty|whisper|bells|bubbles|zarvox|trinoids|albert|bad news|good news|jester|organ|cellos|superstar|wobble)/i;

/** How natural a voice sounds for this language: higher is better. Enhanced, premium and Siri voices first. */
export function voiceScore(v: VoiceLike, lang: string): number {
  const want = lang.toLowerCase();
  const base = want.split("-")[0];
  const have = v.lang.toLowerCase().replace("_", "-");
  let score = 0;
  if (have === want) score += 100;
  else if (have.split("-")[0] === base) score += 60;
  else return -1000; // another language would read his team's words wrong
  if (NATURAL.test(v.name)) score += 40;
  if (ROBOTIC.test(v.name)) score -= 80;
  if (v.localService) score += 10; // on the device: no network, no one else hears the words
  if (v.default) score += 5;
  return score;
}

/** The most natural voice for the language, or null when none speaks it. */
export function bestVoice<V extends VoiceLike>(voices: readonly V[], lang: string): V | null {
  let best: V | null = null;
  let top = -1;
  for (const v of voices) {
    const s = voiceScore(v, lang);
    if (s > top) {
      top = s;
      best = v;
    }
  }
  return best;
}

// --- the device's choices (localStorage, every access wrapped) -----------------------------------------------------

export type ShowMode = "text" | "voice";
const MODE_KEY = (chat: string) => `hq-mode:${chat}`;
const VOICE_KEY = "hq-voice";

type StorageLike = Pick<Storage, "getItem" | "setItem">;
function store(): StorageLike | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** How this chat shows on this device: Text unless he picked Voice. */
export function readMode(chat: string, s: StorageLike | null = store()): ShowMode {
  try {
    return s?.getItem(MODE_KEY(chat)) === "voice" ? "voice" : "text";
  } catch {
    return "text";
  }
}

/** Remembers his pick on this device. Says whether it was kept (blocked storage just forgets it). */
export function saveMode(chat: string, mode: ShowMode, s: StorageLike | null = store()): boolean {
  try {
    if (!s) return false;
    s.setItem(MODE_KEY(chat), mode);
    return true;
  } catch {
    return false;
  }
}

function rememberedVoice(s: StorageLike | null = store()): string | null {
  try {
    return s?.getItem(VOICE_KEY) ?? null;
  } catch {
    return null;
  }
}
function rememberVoice(name: string, s: StorageLike | null = store()) {
  try {
    s?.setItem(VOICE_KEY, name);
  } catch {
    // blocked storage: pick again next time
  }
}

// --- playback --------------------------------------------------------------------------------------------------------

/** Whether this browser can read aloud at all. */
export function canSpeak(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
}

/** The voice to use: the one picked before on this device if it's still here, else the most natural, then remembered. */
function voiceFor(lang: string): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return null;
  const kept = rememberedVoice();
  const same = kept ? voices.find((v) => v.name === kept) : undefined;
  if (same && voiceScore(same, lang) > -1000) return same;
  const best = bestVoice(voices, lang);
  if (best) rememberVoice(best.name);
  return best;
}

export type Playback = { stop: () => void };
let current: Playback | null = null;

/**
 * Reads the text aloud. Call it only from a tap. Stops anything already playing first, so two notes never talk over each
 * other. `onProgress` gets 0 to 1 as the words are read (from `onboundary`, where the browser sends it).
 */
export function speak(text: string, on: { onProgress?: (p: number) => void; onEnd?: () => void } = {}): Playback {
  if (!canSpeak() || !text.trim()) {
    on.onEnd?.();
    return { stop: () => {} };
  }
  current?.stop();
  const synth = window.speechSynthesis;
  synth.cancel();
  const u = new SpeechSynthesisUtterance(text);
  const lang = (typeof navigator !== "undefined" && navigator.language) || "en-US";
  u.lang = lang;
  const voice = voiceFor(lang);
  if (voice) u.voice = voice;
  u.rate = 1;
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    if (current === playback) current = null;
    on.onProgress?.(1);
    on.onEnd?.();
  };
  u.onboundary = (e: SpeechSynthesisEvent) => on.onProgress?.(Math.min(1, (e.charIndex + (e.charLength || 0)) / text.length));
  u.onend = finish;
  u.onerror = finish;
  const playback: Playback = {
    stop: () => {
      if (done) return;
      synth.cancel();
      finish();
    },
  };
  current = playback;
  synth.speak(u);
  return playback;
}
