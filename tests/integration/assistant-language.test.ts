import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { closeDb, getDb } from "@/server/db/client";
import { users } from "@/server/db/schema";
import { updateAssistant } from "@/server/services/accounts";
import { assistantProfile } from "@/lib/assistant";
import { buildContext } from "@/server/jarvis/prompt";
import { buildVoiceSession } from "@/server/jarvis/voice";
import type { SessionUser } from "@/server/auth/sessions";
import { makeUser } from "../helpers";

afterAll(closeDb);

const base = { name: "", style: "friend" as const, notes: "", voice: "marin" as const };

describe("How the skyling talks to me: the language setting", () => {
  it("saves in preferences, defaults to matching the person, and refuses a language that isn't offered", async () => {
    const { user } = await makeUser("Lang Person");
    const db = getDb();
    const read = async () => (await db.select().from(users).where(eq(users.id, user.id)))[0].preferences;
    await updateAssistant(db, user.id, base);
    expect(assistantProfile(await read()).language).toBe("match");
    await updateAssistant(db, user.id, { ...base, language: "ar-sy-aleppo" });
    expect((await read()).assistantLanguage).toBe("ar-sy-aleppo");
    expect(assistantProfile(await read()).language).toBe("ar-sy-aleppo");
    // saving the rest of the personality without the field goes back to matching, never keeps something stale
    await updateAssistant(db, user.id, base);
    expect(assistantProfile(await read()).language).toBe("match");
    await expect(updateAssistant(db, user.id, { ...base, language: "klingon" as never })).rejects.toThrow();
  });

  it("goes into the person's context in the chat and in a call, never the static instructions", async () => {
    const { user } = await makeUser("Voice Lang");
    const prefs = { aiConsentAt: "2026-01-01T00:00:00.000Z", assistantLanguage: "ar-sy-aleppo" as const };
    const input = {
      userName: "Sam",
      tz: "America/New_York",
      now: new Date("2026-12-02T15:00:00Z"),
      accountKind: "standard" as const,
      memories: [],
      preferences: prefs,
    };
    const chat = buildContext(input);
    expect(chat).toContain("Aleppo (Halabi) Syrian Arabic");
    const session: SessionUser = { id: user.id, email: user.email, name: user.name, timezone: "America/New_York", accountKind: "standard", preferences: prefs };
    const v = await buildVoiceSession(session, "home");
    expect(v.instructions).toContain("Aleppo (Halabi) Syrian Arabic");
    expect(v.instructions).toMatch(/Out loud: speak it like a friend on a call/);
    // a person who didn't choose gets the matching line, in both
    const plain = await buildVoiceSession({ ...session, preferences: { aiConsentAt: prefs.aiConsentAt } }, "home");
    expect(plain.instructions).toContain("answer in the language they speak to you");
    expect(plain.instructions).not.toContain("Halabi");
  });
});
