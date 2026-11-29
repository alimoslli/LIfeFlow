import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SLIDE_PX, zoneOf } from "@/hq/ui/hold";

describe("holding Talk (v6 phone-recording)", () => {
  it("letting go where he pressed sends; far enough left drops it; far enough up keeps listening hands-free", () => {
    expect(zoneOf(0, 0)).toBe("send");
    expect(zoneOf(-SLIDE_PX + 1, -10)).toBe("send");
    expect(zoneOf(-SLIDE_PX, 0)).toBe("drop");
    expect(zoneOf(0, -SLIDE_PX)).toBe("lock");
    expect(zoneOf(30, 40)).toBe("send");
    // Both ways at once: the longer slide wins.
    expect(zoneOf(-120, -80)).toBe("drop");
    expect(zoneOf(-80, -120)).toBe("lock");
  });

  it("only the browser's own dictation and speech, nothing paid, and nothing sends on its own", () => {
    const src = readFileSync("src/hq/ui/talk-bar.tsx", "utf8");
    expect(src).toMatch(/webkitSpeechRecognition/);
    expect(src).not.toMatch(/fetch\(|getUserMedia|MediaRecorder|openai|realtime/i);
    // A submit only ever follows his finger or a tap: requestSubmit is called from send(), and send() only from finish().
    expect(src.match(/requestSubmit/g)).toHaveLength(1);
    expect(src).not.toMatch(/useEffect\([^)]*send\(/);
  });
});
