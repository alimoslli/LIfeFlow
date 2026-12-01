import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { bestVoice, estimateSeconds, formatLength, readMode, saveMode, voiceScore, waveform, WORDS_PER_SECOND } from "@/hq/ui/speech";

// Headquarters' voice (Track 1 step 2, VOICE.md 11a/11b): the phone's own speech, a length from the words, a waveform
// that is the same on every reload, and a Text / Voice pick that survives blocked storage.

describe("length from the words", () => {
  it("is about 2.5 words a second, at least a second, and nothing for no words", () => {
    expect(WORDS_PER_SECOND).toBe(2.5);
    expect(estimateSeconds("")).toBe(0);
    expect(estimateSeconds("   ")).toBe(0);
    expect(estimateSeconds("Hi")).toBe(1);
    expect(estimateSeconds("Fixed now. Nothing for you.")).toBe(2); // 5 words
    expect(estimateSeconds(Array(25).fill("word").join(" "))).toBe(10);
    expect(estimateSeconds("one  two\nthree\tfour five")).toBe(2);
  });
  it("reads like a voice note's clock", () => {
    expect(formatLength(0)).toBe("0:00");
    expect(formatLength(5)).toBe("0:05");
    expect(formatLength(72)).toBe("1:12");
    expect(formatLength(estimateSeconds(Array(100).fill("w").join(" ")))).toBe("0:40");
  });
});

describe("waveform", () => {
  it("is the same for the same message id, every time", () => {
    expect(waveform("a1b2")).toEqual(waveform("a1b2"));
    expect(waveform("a1b2", 14)).toHaveLength(14);
  });
  it("differs between messages and stays between 0.25 and 1", () => {
    expect(waveform("one")).not.toEqual(waveform("two"));
    for (const id of ["x", "0b6c5b0e-1d0a-4f1c-9a7e-3f2b1c0d9e8f", ""])
      for (const h of waveform(id)) {
        expect(h).toBeGreaterThanOrEqual(0.25);
        expect(h).toBeLessThanOrEqual(1);
      }
  });
});

describe("the most natural voice", () => {
  const v = (name: string, lang: string, extra: Partial<{ localService: boolean; default: boolean }> = {}) => ({
    name,
    lang,
    localService: extra.localService ?? true,
    default: extra.default ?? false,
  });
  it("puts enhanced, premium and Siri voices first for the language", () => {
    const voices = [v("Fred", "en-US", { default: true }), v("Samantha (Enhanced)", "en-US"), v("Thomas", "fr-FR"), v("Daniel", "en-GB")];
    expect(bestVoice(voices, "en-US")?.name).toBe("Samantha (Enhanced)");
    expect(bestVoice([v("Ava (Premium)", "en-US"), v("Siri Voice 2", "en-US")], "en-US")?.name).toMatch(/Ava|Siri/);
  });
  it("prefers the exact region, then the same language, never another language", () => {
    expect(bestVoice([v("Daniel", "en-GB"), v("Alex", "en-US")], "en-US")?.name).toBe("Alex");
    expect(bestVoice([v("Daniel", "en-GB")], "en-US")?.name).toBe("Daniel");
    expect(bestVoice([v("Thomas", "fr-FR")], "en-US")).toBeNull();
    expect(bestVoice([], "en-US")).toBeNull();
  });
  it("pushes novelty and compact voices down", () => {
    expect(voiceScore(v("Zarvox", "en-US"), "en-US")).toBeLessThan(voiceScore(v("Karen", "en-US"), "en-US"));
    expect(bestVoice([v("Bad News", "en-US", { default: true }), v("Karen", "en-US")], "en-US")?.name).toBe("Karen");
  });
  it("reads the underscore form some browsers report", () => {
    expect(bestVoice([v("Android voice", "en_US")], "en-US")?.name).toBe("Android voice");
  });
});

describe("Text or Voice, remembered on the device", () => {
  const mem = () => {
    const m = new Map<string, string>();
    return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, val: string) => void m.set(k, val) };
  };
  const throwing = {
    getItem: () => {
      throw new Error("SecurityError");
    },
    setItem: () => {
      throw new Error("QuotaExceededError");
    },
  };
  it("defaults to Text and keeps his pick per chat", () => {
    const s = mem();
    expect(readMode("room", s)).toBe("text");
    expect(saveMode("room", "voice", s)).toBe(true);
    expect(readMode("room", s)).toBe("voice");
    expect(readMode("developer", s)).toBe("text");
  });
  it("still works when storage throws or is missing: Text, and the pick is just not kept", () => {
    expect(readMode("room", throwing)).toBe("text");
    expect(saveMode("room", "voice", throwing)).toBe(false);
    expect(readMode("room", null)).toBe("text");
    expect(saveMode("room", "voice", null)).toBe(false);
  });
});

describe("HQ's look", () => {
  const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));
  const files = [...walk("src/hq"), ...walk("src/app/hq")].filter((p) => /\.(ts|tsx)$/.test(p));
  it("uses only pixel icons (no lucide)", () => {
    for (const f of files) expect(readFileSync(f, "utf8"), f).not.toMatch(/lucide-react/);
  });
  it("never starts playback on its own: speak() is called only from a tap handler", () => {
    for (const f of files) {
      const src = readFileSync(f, "utf8");
      expect(src, f).not.toMatch(/autoplay|autoPlay/);
      if (f.endsWith("play.tsx")) expect(src).toMatch(/const toggle = useCallback\(\(\) => \{[\s\S]*?speak\(/);
      else if (!f.endsWith("speech.ts")) expect(src, f).not.toMatch(/\bspeak\(/);
    }
  });
  it("every HQ page and action checks the owner first", () => {
    for (const f of files.filter((p) => p.startsWith("src/app/hq/") && /(page|layout)\.tsx$|actions\.ts$/.test(p))) {
      const src = readFileSync(f, "utf8");
      const fns = src.match(/export (default )?async function [\s\S]*?\{\s*(const \w+ = )?await (\w+)\(/g) ?? [];
      expect(fns.length, f).toBeGreaterThan(0);
      for (const fn of fns) expect(fn, f).toMatch(/await requireAdmin\($/);
    }
  });
});
