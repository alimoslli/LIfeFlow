import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { closeDb, getDb } from "@/server/db/client";
import { hqActivity, hqRoomMessages, rateLimitBuckets } from "@/server/db/schema";
import { twilioSignature } from "@/server/integrations/twilio";
import { postAgentMessage, postOwnerMessage } from "@/server/services/hq-room";
import {
  headNamed,
  hqWhatsappConfig,
  relayToWhatsapp,
  routeOf,
  takeWhatsappMessage,
  WHATSAPP_IN_PER_HOUR,
  WHATSAPP_OUT_PER_HOUR,
  type HqWhatsappConfig,
} from "@/server/services/hq-whatsapp";

/* The WhatsApp line into HQ (owner's yes, 2026-12-03): only his number, signed by Twilio, into the room; replies back to him only. */

afterAll(closeDb);
const db = () => getDb();

const cfg: HqWhatsappConfig = {
  accountSid: "AC" + "1".repeat(32),
  authToken: "secret-token",
  from: "+15550001111",
  owner: "+15552223333",
  appUrl: "https://lifeflow.test",
  webhookBase: "https://lifeflow.test",
};
const URL_IN = "https://lifeflow.test/api/hq/whatsapp";
let n = 0;
const sid = () => `SM${String(++n).padStart(32, "0")}`;
const msg = (over: Record<string, string> = {}) => ({
  AccountSid: cfg.accountSid,
  From: `whatsapp:${cfg.owner}`,
  To: `whatsapp:${cfg.from}`,
  Body: "How's the launch going?",
  MessageSid: sid(),
  ...over,
});
const signed = (p: Record<string, string>) => twilioSignature(cfg.authToken, URL_IN, p);
const noWake = async () => "off" as const;

beforeEach(async () => {
  await db().delete(hqRoomMessages);
  await db().delete(hqActivity);
  await db().delete(rateLimitBuckets);
});

const ownerRows = () => db().select().from(hqRoomMessages).where(eq(hqRoomMessages.fromRole, "owner"));

describe("settings", () => {
  it("is off until every setting is there, and the business number can't be his own", () => {
    const env = {
      TWILIO_ACCOUNT_SID: cfg.accountSid,
      TWILIO_AUTH_TOKEN: cfg.authToken,
      HQ_WHATSAPP_FROM: "whatsapp:+15550001111",
      HQ_WHATSAPP_OWNER: "+1 (555) 222-3333",
      APP_URL: "https://lifeflow.test/",
    };
    expect(hqWhatsappConfig({})).toBeNull();
    expect(hqWhatsappConfig({ ...env, HQ_WHATSAPP_OWNER: "" })).toBeNull();
    expect(hqWhatsappConfig({ ...env, HQ_WHATSAPP_OWNER: env.HQ_WHATSAPP_FROM })).toBeNull();
    expect(hqWhatsappConfig({ ...env, TWILIO_WHATSAPP_NUMBER: "+15550001111" })).toBeNull();
    expect(hqWhatsappConfig({ ...env, TWILIO_PHONE_NUMBER: "+1 555 000 1111" })).toBeNull();
    expect(hqWhatsappConfig(env)).toEqual(cfg);
  });
});

describe("the address Twilio signs", () => {
  const env = {
    TWILIO_ACCOUNT_SID: cfg.accountSid,
    TWILIO_AUTH_TOKEN: cfg.authToken,
    HQ_WHATSAPP_FROM: "+15550001111",
    HQ_WHATSAPP_OWNER: "+15552223333",
    APP_URL: "https://app.skylingsapp.com",
  };
  it("is the HQ address when HQ_HOST is set, and APP_URL as today when it is not", async () => {
    const hq = hqWhatsappConfig({ ...env, HQ_HOST: "hq.skylingsapp.com" })!;
    const plain = hqWhatsappConfig(env)!;
    expect(hq.webhookBase).toBe("https://hq.skylingsapp.com");
    expect(plain.webhookBase).toBe("https://app.skylingsapp.com");
    const sign = (base: string, p: Record<string, string>) => twilioSignature(cfg.authToken, `${base}/api/hq/whatsapp`, p);
    const p1 = msg({ Body: "hello via hq" });
    expect((await takeWhatsappMessage(db(), hq, p1, sign("https://hq.skylingsapp.com", p1), { wake: noWake })).status).toBe("taken");
    // a signature made for the app address no longer counts once HQ has its own
    const p2 = msg({ Body: "wrong address" });
    expect((await takeWhatsappMessage(db(), hq, p2, sign("https://app.skylingsapp.com", p2), { wake: noWake })).status).toBe("dropped");
    const p3 = msg({ Body: "no HQ host" });
    expect((await takeWhatsappMessage(db(), plain, p3, sign("https://app.skylingsapp.com", p3), { wake: noWake })).status).toBe("taken");
    const p4 = msg({ Body: "hq address, no HQ host" });
    expect((await takeWhatsappMessage(db(), plain, p4, sign("https://hq.skylingsapp.com", p4), { wake: noWake })).status).toBe("dropped");
  });
});

describe("who it is for", () => {
  it("sends @name to that head's private line, and everything else to the room for the COO", () => {
    expect(routeOf("@CFO what did we spend this week?")).toEqual({ chat: "finance", role: "finance", text: "what did we spend this week?" });
    expect(routeOf("@marketing: post the teaser?")).toMatchObject({ chat: "marketing", role: "marketing" });
    expect(routeOf("@COO anything for me?")).toEqual({ chat: "room", role: "assistant", text: "anything for me?" });
    expect(routeOf("hey team")).toEqual({ chat: "room", role: "assistant", text: "hey team" });
    // An @name that isn't a head stays in the room, words and all.
    expect(routeOf("@bob can you look")).toEqual({ chat: "room", role: "assistant", text: "@bob can you look" });
    // A bare @name with nothing after it is just words for the COO.
    expect(routeOf("@CFO")).toMatchObject({ chat: "room", role: "assistant" });
    expect(headNamed("Quality & Security")).toBe("qa");
    expect(headNamed("engineering")).toBe("developer");
  });
});

describe("taking his message in", () => {
  it("saves a signed message from his number as his, and wakes the chat it is for", async () => {
    const woke: string[] = [];
    const p = msg({ Body: "@CFO what did we spend?" });
    const r = await takeWhatsappMessage(db(), cfg, p, signed(p), {
      wake: async (_d, id, role) => {
        woke.push(`${id} ${role}`);
        return "sent";
      },
    });
    expect(r).toMatchObject({ status: "taken", role: "finance", replayed: false, wake: "sent" });
    const [row] = await ownerRows();
    expect(row).toMatchObject({ chat: "finance", fromRole: "owner", body: "what did we spend?", clientId: `wa:${p.MessageSid}` });
    expect(woke).toEqual([`${row.id} finance`]);
  });

  it("drops a bad or missing signature, any other number, another business number or account, and empty words", async () => {
    const good = msg();
    const cases: [Record<string, string>, string | null][] = [
      [good, null],
      [good, "bad"],
      [good, signed({ ...good, Body: "changed" })],
      [msg({ From: "whatsapp:+15559998888" }), "sign"],
      [msg({ From: cfg.owner }), "sign"], // a plain SMS, not WhatsApp
      [msg({ To: "whatsapp:+15550002222" }), "sign"],
      [msg({ AccountSid: "AC" + "2".repeat(32) }), "sign"],
      [msg({ Body: "   " }), "sign"],
      [msg({ MessageSid: "x" }), "sign"],
    ];
    for (const [p, sig] of cases) {
      const r = await takeWhatsappMessage(db(), cfg, p, sig === "sign" ? signed(p) : sig, { wake: noWake });
      expect(r, JSON.stringify(p)).toEqual({ status: "dropped" });
    }
    expect(await ownerRows()).toEqual([]);
  });

  it("takes a Twilio retry once and never wakes twice", async () => {
    let wakes = 0;
    const wake = async () => {
      wakes++;
      return "sent" as const;
    };
    const p = msg();
    const a = await takeWhatsappMessage(db(), cfg, p, signed(p), { wake });
    const b = await takeWhatsappMessage(db(), cfg, p, signed(p), { wake });
    expect(b).toMatchObject({ status: "taken", replayed: true, messageId: (a as { messageId: string }).messageId });
    expect(wakes).toBe(1);
    expect(await ownerRows()).toHaveLength(1);
  });

  it("stops taking messages past the hourly cap", async () => {
    for (let i = 0; i < WHATSAPP_IN_PER_HOUR; i++) {
      const p = msg({ Body: `note ${i}` });
      expect((await takeWhatsappMessage(db(), cfg, p, signed(p), { wake: noWake })).status).toBe("taken");
    }
    const p = msg();
    expect(await takeWhatsappMessage(db(), cfg, p, signed(p), { wake: noWake })).toEqual({ status: "dropped" });
  });
});

describe("sending a head's reply back", () => {
  const sent: { to: string; text: string; from: string }[] = [];
  const send = async (c: { from: string; whatsappFrom?: string }, to: string, text: string) => {
    sent.push({ to, text, from: c.whatsappFrom ?? c.from });
    return "SMsent";
  };
  beforeEach(() => {
    sent.length = 0;
  });
  const fromWhatsapp = async (now?: Date) => {
    const p = msg();
    const r = await takeWhatsappMessage(db(), cfg, p, signed(p), { wake: noWake, now });
    return (r as { messageId: string }).messageId;
  };

  it("sends a reply to his WhatsApp message to his number only, the head's name first, plain text", async () => {
    const asked = await fromWhatsapp();
    const r = await postAgentMessage(db(), { role: "assistant", keyName: "coo" }, { text: "Going well. Two fixes shipped today.", replyTo: asked });
    expect(r.held).toBe(false);
    expect(await relayToWhatsapp(db(), r.message, { config: cfg, send })).toBe("sent");
    expect(sent).toEqual([{ to: `whatsapp:${cfg.owner}`, from: cfg.from, text: "COO: Going well. Two fixes shipped today." }]);
  });

  it("never sends a message held for the COO to say simpler", async () => {
    const asked = await fromWhatsapp();
    const r = await postAgentMessage(db(), { role: "assistant", keyName: "coo" }, { text: "Going well. **Two** fixes shipped today.", replyTo: asked });
    expect(r.held).toBe(true);
    expect(await relayToWhatsapp(db(), r.message, { config: cfg, send })).toBe("not_for_whatsapp");
    expect(sent).toEqual([]);
  });

  it("sends nothing that isn't a reply to one of his WhatsApp messages", async () => {
    const typed = (await postOwnerMessage(db(), { email: "o@x" }, { text: "typed in HQ" })).message.id;
    const toTyped = await postAgentMessage(db(), { role: "assistant", keyName: "coo" }, { text: "Got it.", replyTo: typed });
    const loose = await postAgentMessage(db(), { role: "marketing", keyName: "m" }, { text: "Teaser's cut." });
    expect(await relayToWhatsapp(db(), toTyped.message, { config: cfg, send })).toBe("not_for_whatsapp");
    expect(await relayToWhatsapp(db(), loose.message, { config: cfg, send })).toBe("not_for_whatsapp");
    expect(await relayToWhatsapp(db(), toTyped.message, { config: null, send })).toBe("off");
    expect(sent).toEqual([]);
  });

  it("holds a reply in HQ once WhatsApp's 24-hour window has closed", async () => {
    const asked = await fromWhatsapp(new Date(Date.now() - 25 * 3_600_000));
    const r = await postAgentMessage(db(), { role: "finance", keyName: "f" }, { text: "We spent $40 on ads.", replyTo: asked });
    expect(await relayToWhatsapp(db(), r.message, { config: cfg, send })).toBe("window_closed");
    expect(sent).toEqual([]);
  });

  it("keeps messages between heads in HQ, even when they answer his message", async () => {
    const asked = await fromWhatsapp();
    const r = await postAgentMessage(
      db(),
      { role: "developer", keyName: "d" },
      { text: "Passing this to Finance.", replyTo: asked, level: "hand_off", to: "finance" },
    );
    expect(await relayToWhatsapp(db(), r.message, { config: cfg, send })).toBe("not_for_whatsapp");
    expect(sent).toEqual([]);
  });

  it("caps replies sent an hour", async () => {
    const asked = await fromWhatsapp();
    const r = await postAgentMessage(db(), { role: "assistant", keyName: "coo" }, { text: "On it.", replyTo: asked });
    for (let i = 0; i < WHATSAPP_OUT_PER_HOUR; i++) expect(await relayToWhatsapp(db(), r.message, { config: cfg, send })).toBe("sent");
    expect(await relayToWhatsapp(db(), r.message, { config: cfg, send })).toBe("limited");
  });

  it("never throws when Twilio refuses", async () => {
    const asked = await fromWhatsapp();
    const r = await postAgentMessage(db(), { role: "assistant", keyName: "coo" }, { text: "On it.", replyTo: asked });
    const failing = async () => {
      throw new Error("down");
    };
    expect(await relayToWhatsapp(db(), r.message, { config: cfg, send: failing })).toBe("failed");
  });
});
