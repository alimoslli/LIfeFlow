import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db/client";
import { rateLimitBuckets } from "@/server/db/schema";
import { wakeConfig, wakeFor, wakeRoleFor, WAKES_PER_HOUR } from "@/server/services/hq-wake";
import { chatForRole } from "../../scripts/hq";

/* Waking the COO's chat for one of the owner's messages (owner, 2026-11-30): only when he set it up, only the id, never an error. */

afterAll(closeDb);
beforeEach(async () => {
  await getDb().delete(rateLimitBuckets);
});

const ID = "6f1c2c1e-6a43-4b3a-9a59-0d7c2f8f0a11";
const URL_OK = "https://api.anthropic.com/v1/claude_code/routines/trig_01WakeTaskAbcdef123456/fire";
const config = { url: URL_OK, token: "t".repeat(40) };

describe("waking a chat from HQ", () => {
  it("is off until both settings are right, and only Claude's own fire address is accepted", () => {
    expect(wakeConfig({})).toBeNull();
    expect(wakeConfig({ HQ_WAKE_FIRE_URL: URL_OK })).toBeNull();
    expect(wakeConfig({ HQ_WAKE_FIRE_URL: "https://evil.example/fire", HQ_WAKE_FIRE_TOKEN: "t".repeat(40) })).toBeNull();
    expect(wakeConfig({ HQ_WAKE_FIRE_URL: URL_OK, HQ_WAKE_FIRE_TOKEN: "t".repeat(40) })).toEqual(config);
  });

  it("sends only the message's id and its head, with the token in the header, and never throws", async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const ok: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), init: init! });
      return new Response("{}", { status: 200 });
    };
    expect(await wakeFor(getDb(), ID, "assistant", { config: null, fetch: ok })).toBe("off");
    expect(await wakeFor(getDb(), "not an id; rm -rf", "assistant", { config, fetch: ok })).toBe("off");
    expect(calls).toEqual([]);
    expect(await wakeFor(getDb(), ID, "assistant", { config, fetch: ok })).toBe("sent");
    expect(calls[0].url).toBe(URL_OK);
    expect(calls[0].init.body).toBe(JSON.stringify({ text: `${ID} assistant` }));
    expect((calls[0].init.headers as Record<string, string>).authorization).toBe(`Bearer ${config.token}`);
    expect(calls[0].init.redirect).toBe("error");
    expect(await wakeFor(getDb(), ID, "assistant", { config, fetch: async () => new Response("no", { status: 401 }) })).toBe("refused");
    expect(
      await wakeFor(getDb(), ID, "assistant", {
        config,
        fetch: async () => {
          throw new Error("down");
        },
      }),
    ).toBe("unreachable");
  });

  it("wakes the head a private line is for, the COO for the room, and the woken chat finds that head's chat", async () => {
    expect(wakeRoleFor("room")).toBe("assistant");
    expect(wakeRoleFor("developer")).toBe("developer");
    expect(wakeRoleFor("nonsense")).toBe("assistant");
    expect(await wakeFor(getDb(), ID, "boss" as never, { config, fetch: async () => new Response("{}") })).toBe("off");
    const chats = [
      { id: "session_01Coo", role: "assistant" },
      { id: "session_01Cto", role: "developer" },
    ];
    expect(chatForRole(chats, "developer")).toBe("session_01Cto");
    expect(chatForRole(chats, "finance")).toBeNull();
    expect(chatForRole(undefined, "assistant")).toBeNull();
  });

  it("stops after a burst: the same hour's later messages wait for the chat that is already awake", async () => {
    let n = 0;
    const ok: typeof fetch = async () => {
      n++;
      return new Response("{}", { status: 200 });
    };
    for (let i = 0; i < WAKES_PER_HOUR; i++) expect(await wakeFor(getDb(), ID, "assistant", { config, fetch: ok })).toBe("sent");
    expect(await wakeFor(getDb(), ID, "assistant", { config, fetch: ok })).toBe("limited");
    expect(n).toBe(WAKES_PER_HOUR);
  });
});
