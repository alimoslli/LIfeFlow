import { describe, expect, it } from "vitest";
import { fitLongSide, imageMagicOk, loopBounds, parseImageDataUrl, placeCard, SCREEN_LONG_SIDE, type Rect } from "@/lib/screen";
import { hm12, keptFromRows, pinHeadline, rowOk, rowsFromProposal, rowWords, type Proposal } from "@/lib/screen-pin";

describe("downscaling a picture", () => {
  it("never leaves a long side over 1280 and never makes a picture larger", () => {
    expect(fitLongSide(2880, 1800)).toEqual({ width: 1280, height: 800 });
    expect(fitLongSide(1800, 2880)).toEqual({ width: 800, height: 1280 });
    expect(fitLongSide(1000, 600)).toEqual({ width: 1000, height: 600 });
    expect(fitLongSide(5120, 1)).toEqual({ width: 1280, height: 1 });
    expect(fitLongSide(0, 0)).toEqual({ width: 0, height: 0 });
    for (const [w, h] of [
      [3456, 2234],
      [1920, 1080],
      [390, 844],
    ])
      expect(Math.max(...Object.values(fitLongSide(w, h)))).toBeLessThanOrEqual(SCREEN_LONG_SIDE);
  });
});

describe("a drawn loop", () => {
  it("has a box, and a click or a straight line is not a loop", () => {
    expect(
      loopBounds([
        { x: 10, y: 20 },
        { x: 110, y: 25 },
        { x: 60, y: 120 },
      ]),
    ).toEqual({ x: 10, y: 20, width: 100, height: 100 });
    expect(loopBounds([{ x: 1, y: 1 }])).toBeNull();
    expect(
      loopBounds([
        { x: 0, y: 0 },
        { x: 50, y: 0 },
        { x: 100, y: 0 },
      ]),
    ).toBeNull();
  });
});

describe("the card beside the circled area", () => {
  const screen: Rect = { x: 0, y: 0, width: 1440, height: 900 };
  const size = { width: 336, height: 300 };
  const overlaps = (a: Rect, b: Rect) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

  it("sits beside the area, never over it, wherever the area is", () => {
    const areas: Rect[] = [
      { x: 100, y: 100, width: 400, height: 300 },
      { x: 1000, y: 500, width: 400, height: 300 },
      { x: 0, y: 0, width: 200, height: 200 },
      { x: 1240, y: 700, width: 200, height: 200 },
      { x: 500, y: 300, width: 440, height: 300 },
      { x: 20, y: 20, width: 1400, height: 160 },
    ];
    for (const area of areas) {
      const at = placeCard(area, size, screen)!;
      expect(at).toBeTruthy();
      expect(overlaps(at, area)).toBe(false);
      expect(at.x).toBeGreaterThanOrEqual(0);
      expect(at.y).toBeGreaterThanOrEqual(0);
      expect(at.x + at.width).toBeLessThanOrEqual(screen.width);
      expect(at.y + at.height).toBeLessThanOrEqual(screen.height);
    }
  });
  it("keeps clear of the skyling too when there is room", () => {
    const skyling: Rect = { x: 1280, y: 740, width: 124, height: 124 };
    const area = { x: 800, y: 500, width: 300, height: 250 };
    const at = placeCard(area, size, screen, [skyling])!;
    expect(overlaps(at, area)).toBe(false);
    expect(overlaps(at, skyling)).toBe(false);
  });
  it("says there is no place when the area leaves no room beside it (the caller docks it to an edge)", () => {
    expect(placeCard({ x: 8, y: 8, width: 1424, height: 884 }, size, screen)).toBeNull();
  });
});

describe("the picture that arrives", () => {
  it("is a JPEG or PNG data URL whose bytes are that format", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]).toString("base64");
    const parsed = parseImageDataUrl(`data:image/jpeg;base64,${jpeg}`)!;
    expect(parsed.mimeType).toBe("image/jpeg");
    expect(parsed.bytes).toBe(7);
    expect(imageMagicOk("image/jpeg", jpeg)).toBe(true);
    expect(imageMagicOk("image/png", jpeg)).toBe(false);
    expect(parseImageDataUrl("data:image/svg+xml;base64,AAAA")).toBeNull();
    expect(parseImageDataUrl("data:image/jpeg;base64,not base64!")).toBeNull();
    expect(parseImageDataUrl(42)).toBeNull();
  });
});

describe("Put them on your sky: the rows", () => {
  const proposal: Proposal = {
    classes: [],
    jobs: [
      {
        name: "Campus Coffee",
        shifts: [
          { date: "2026-12-03", startTime: "16:00", endTime: "21:00" },
          { date: "2026-12-04", startTime: "16:00", endTime: "21:00" },
          { date: "2026-12-05", startTime: "09:00", endTime: "15:00" },
          { date: "2026-12-06", startTime: "09:00", endTime: "15:00" },
        ],
      },
    ],
  };
  it('says "4 shifts this week. Put them on your sky?" and one row each', () => {
    const rows = rowsFromProposal(proposal);
    expect(rows).toHaveLength(4);
    expect(pinHeadline(rows, "2026-12-02")).toBe("4 shifts this week. Put them on your sky?");
    expect(rowWords(rows[0])).toEqual({ title: "Campus Coffee", detail: "Thu, Dec 3, 4:00 PM to 9:00 PM" });
  });
  it("counts only the rows kept, and says 'this week' only when every kept thing is in the next 7 days", () => {
    const rows = rowsFromProposal(proposal);
    rows[3].keep = false;
    expect(pinHeadline(rows, "2026-12-02")).toBe("3 shifts this week. Put them on your sky?");
    expect(pinHeadline(rows, "2026-12-20")).toBe("3 shifts. Put them on your sky?");
    expect(
      pinHeadline(
        rows.map((r, i) => ({ ...r, keep: i === 0 })),
        "2026-12-02",
      ),
    ).toBe("1 shift this week. Put it on your sky?");
    expect(
      pinHeadline(
        rows.map((r) => ({ ...r, keep: false })),
        "2026-12-02",
      ),
    ).toBe("Nothing to put on your sky.");
  });
  it("sends back only what is kept and whole, grouped by job, with the person's fixes", () => {
    const rows = rowsFromProposal({
      ...proposal,
      classes: [{ name: "BIO 110", days: [1, 3], startTime: "10:00", endTime: "10:50" }],
      deadlines: [{ title: "Lab report", courseName: "BIO 110", kind: "lab", dueDate: "2026-12-04", dueTime: "23:59" }],
    });
    rows.find((r) => r.id === "s0.1")!.keep = false; // dropped
    rows.find((r) => r.id === "s0.2")!.start = "9am"; // not a time: not whole, so not sent
    rows.find((r) => r.id === "s0.0")!.end = "22:00"; // fixed
    rows.find((r) => r.id === "d0")!.name = "Lab 4 report";
    const kept = keptFromRows(rows);
    expect(kept.jobs).toEqual([
      {
        name: "Campus Coffee",
        weekly: [],
        shifts: [
          { date: "2026-12-03", startTime: "16:00", endTime: "22:00" },
          { date: "2026-12-06", startTime: "09:00", endTime: "15:00" },
        ],
      },
    ]);
    expect(kept.classes).toEqual([{ name: "BIO 110", days: [1, 3], startTime: "10:00", endTime: "10:50", location: null }]);
    expect(kept.deadlines).toEqual([{ title: "Lab 4 report", courseName: "BIO 110", kind: "lab", dueDate: "2026-12-04", dueTime: "23:59" }]);
    expect(rowOk(rows.find((r) => r.id === "s0.2")!)).toBe(false);
  });
  it("a pay rate has nowhere to go: nothing in the rows or what is sent carries one", () => {
    const rows = rowsFromProposal(proposal);
    expect(JSON.stringify(keptFromRows(rows))).not.toMatch(/rate|pay|cents/i);
    expect(hm12("16:30")).toBe("4:30 PM");
  });
});

describe("sharper looks (owner, 2026-12-02)", () => {
  it("the reader asks for the most detail its model takes: original from gpt-5.4, otherwise high", async () => {
    const { sharpestDetail } = await import("@/server/services/schedule-photo");
    expect(sharpestDetail("gpt-5.5")).toBe("original");
    expect(sharpestDetail("gpt-5.4-mini")).toBe("original");
    expect(sharpestDetail("gpt-6")).toBe("original");
    expect(sharpestDetail("gpt-5.2")).toBe("high");
    expect(sharpestDetail("gpt-4o")).toBe("high");
    expect(sharpestDetail("something-else")).toBe("high");
  });
  it("the circled part's route accepts a picture at its own pixels (a PNG or a JPEG 92 up to 3.2 MB) and the reader is asked sharp", async () => {
    const { SCREEN_MAX_BYTES } = await import("@/lib/screen");
    expect(SCREEN_MAX_BYTES).toBeGreaterThanOrEqual(3_000_000);
    expect(SCREEN_MAX_BYTES).toBeLessThan(4_500_000 * 0.75);
    const fs = await import("node:fs");
    const route = fs.readFileSync("src/app/api/jarvis/screen/read/route.ts", "utf8");
    expect(route).toContain("sharp: true");
  });
  it("the live call gets the highest detail, for the first picture and for a circled part, with the circled-part words", async () => {
    const fs = await import("node:fs");
    const src = fs.readFileSync("src/components/jarvis/voice-call.tsx", "utf8");
    // the first picture, a circled part, and a picture taken because they asked it to look (look now, Mac calls)
    expect(src.match(/detail: "high"/g)?.length).toBe(3);
    expect(src).toContain("This is the part they just circled. Answer about exactly this.");
    expect(src).toContain('type: "conversation.item.create"');
  });
  it("the voice instructions for a look say: answer about the circled part, and when it can't be read, say so and ask them to circle it, never guess a nearby word", async () => {
    const { voiceInstructions } = await import("@/server/jarvis/voice");
    const text = voiceInstructions("context", true);
    expect(text).toContain("This is the part they just circled.");
    expect(text).toMatch(/can't read something clearly, say so plainly and ask them to circle it/);
    expect(text).toMatch(/Never guess a word, a number or a name, and never answer about a nearby word/);
    expect(voiceInstructions("context", false)).not.toContain("ask them to circle it");
  });
});
