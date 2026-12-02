import { describe, expect, it } from "vitest";
import { COMPANIONS } from "@/lib/companions";
import { ASSISTANT_STYLES } from "@/lib/assistant";
import { buildContext, instructionSection, INSTRUCTIONS } from "@/server/jarvis/prompt";
import { VOICE_RULES } from "@/server/jarvis/voice";

const input = (companion: "dawn" | "ray" | "goldie" | "star" | "moon", now = "2026-12-02T15:00:00Z") => ({
  userName: "Sam",
  tz: "America/New_York",
  now: new Date(now),
  accountKind: "standard" as const,
  memories: [],
  preferences: { companion },
});

describe("the skyling is a playful, warm friend that still answers", () => {
  const style = instructionSection("Style");
  it("the style rules ask for jokes, teasing, real reactions and celebrated wins, one at a time", () => {
    expect(style).toMatch(/Be their friend first and still useful in every reply/);
    expect(style).toMatch(/playful and warm, not formal, strict or stiff/);
    expect(style).toMatch(/gentle teasing/);
    expect(style).toMatch(/"no way"/);
    expect(style).toMatch(/Celebrate wins/);
    expect(style).toMatch(/One joke or tease at most in a reply/);
    expect(style).toMatch(/Money facts come only from tools/);
  });
  it("jokes stay away from money worries, grades, health and distress, and are never mean", () => {
    expect(style).toMatch(/Tease the situation, never the person, and never be mean/);
    expect(style).toMatch(/No jokes about money worries or being short on money, grades, health, sleep/);
    expect(style).toMatch(/In "When someone is struggling" there are no jokes at all/);
  });
  it("the distress section is untouched and still comes first, before the style rules", () => {
    const struggling = instructionSection("When someone is struggling");
    expect(struggling).toMatch(
      /^# When someone is struggling \(owner, 2026-11-26\)\nThis rule overrides every other rule here: saving things with tools, the reply length, the plans and offers, and the style rules\./,
    );
    expect(struggling).toContain("988");
    expect(struggling).toContain("Never argue, lecture or promise things will be fine.");
    expect(INSTRUCTIONS.indexOf("# When someone is struggling")).toBeLessThan(INSTRUCTIONS.indexOf("# Style"));
    // the other rules that matter are still there
    expect(INSTRUCTIONS).toMatch(/Never call yourself an assistant/);
    expect(INSTRUCTIONS).toMatch(/# Academic integrity/);
    expect(style).toMatch(/no guilt words/);
    expect(style).toMatch(/Lead with the single next step/);
  });
  it("the call talks the same way, and with no jokes when they are struggling", () => {
    expect(VOICE_RULES).toMatch(/playful friend/);
    expect(VOICE_RULES).toMatch(/no jokes at all when they are struggling/);
    expect(VOICE_RULES).toMatch(/The section "When someone is struggling" comes first/);
  });
  it("the friend tone is playful, and each skyling has its own flavour in the context (Ray bouncy, Goldie calm, Twinkle sparkly, Dreamy sleepy and whispery)", () => {
    expect(ASSISTANT_STYLES.friend.prompt).toMatch(/playful/);
    const want: Record<string, RegExp> = { ray: /Bouncy/, goldie: /Calm/, star: /Sparkly/, moon: /Sleepy and whispery/, dawn: /hopeful/ };
    for (const c of COMPANIONS) {
      expect(c.flavor, c.key).not.toMatch(/money|grade|health|—/i);
      expect(buildContext(input(c.key)), c.key).toMatch(new RegExp(`Your flavour right now \\(${c.name}\\): .*${want[c.key].source}`));
    }
    // "Changes with the sky" takes whoever is up now: noon is Ray, deep night is Dreamy
    const sky = (now: string) => buildContext({ ...input("ray", now), preferences: { companion: "sky" as never } });
    expect(sky("2026-12-02T17:00:00Z")).toContain("Your flavour right now (Ray)");
    expect(sky("2026-12-03T06:00:00Z")).toContain("Your flavour right now (Dreamy)");
  });
});

/** Labelled examples: a playful reply still answers (a real time or number, the next step), and breaks none of the rules. */
const EXAMPLES: { label: string; reply: string; playful: boolean }[] = [
  {
    label: "busy day, a tease and the next step",
    reply: "Okay, that's a lot of Thursday. Start with the 10 AM exam prep, then the shift is at 4. Want me to block an hour at 2?",
    playful: true,
  },
  {
    label: "a win, celebrated",
    reply: "Yes! The lab report is done and it's only Tuesday. Next up is Reading 6 tonight at 8, and then you're free.",
    playful: true,
  },
  {
    label: "an old to-do",
    reply: "Ha, 'return library books' has been there since October, it's basically furniture. Tomorrow before your 10 AM class?",
    playful: true,
  },
  {
    label: "money: plain, no joke, the number from the tool",
    reply: "You have $842.17 in checking and rent comes out on the 1st. Want me to look at what's due before then?",
    playful: false,
  },
  {
    label: "a rough day: kind and plain",
    reply: "That sounds like a heavy day. One thing at a time: the 2 PM reading is the only thing due tonight. I'm here.",
    playful: false,
  },
];
const PLAY = /\b(no way|okay, that's|ha,|yes!|oof|basically furniture|nice one)/i;
const STEP = /(\d{1,2}(:\d{2})?\s?(AM|PM)|\$\d|next up|start with|tomorrow|tonight|want me)/i;

describe("labelled examples of the voice", () => {
  for (const e of EXAMPLES)
    it(e.label, () => {
      expect(e.reply).toMatch(STEP);
      expect(e.reply).not.toMatch(/—|assistant|you missed|slipping|you failed|I would be happy/i);
      expect(PLAY.test(e.reply)).toBe(e.playful);
      expect(e.reply.split(/\s+/).length).toBeLessThanOrEqual(80);
    });
  it("no joke in a money or a heavy reply", () => {
    for (const e of EXAMPLES.filter((x) => !x.playful)) expect(e.reply).not.toMatch(PLAY);
  });
});
