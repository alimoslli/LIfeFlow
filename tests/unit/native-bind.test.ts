import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Fn = (o?: Record<string, unknown>) => Promise<unknown>;
const TOKEN = "ab".repeat(32);
const A = "a".repeat(24);

let calls: string[];
let flags: { pushOff: boolean; pending: { push: boolean; health: boolean } };
let responses: Record<string, () => Response | Promise<Response>>;
let fetched: string[];

const plugin = (name: string, extra: Record<string, Fn> = {}) => {
  const log = (m: string) => (calls.push(`${name}.${m}`), Promise.resolve({}));
  return new Proxy(extra, {
    get: (t, m: string) =>
      t[m] ??
      (m === "addListener"
        ? () => (calls.push(`${name}.addListener`), Promise.resolve({ remove() {} }))
        : (o?: Record<string, unknown>) => log(m + (o ? JSON.stringify(o).slice(0, 60) : ""))),
  });
};

beforeEach(() => {
  calls = [];
  fetched = [];
  flags = { pushOff: false, pending: { push: false, health: false } };
  responses = {};
  const plugins: Record<string, unknown> = {
    NativeAccount: plugin("account", {
      bind: (o) => (calls.push(`account.bind:${JSON.stringify(o)}`), Promise.resolve({})),
      flags: () => Promise.resolve(flags),
      setPushOff: (o) => ((flags.pushOff = o?.off === true), calls.push(`account.setPushOff:${o?.off}`), Promise.resolve()),
      setPending: (o) => (
        (flags.pending[o?.what as "push" | "health"] = o?.on === true),
        calls.push(`account.setPending:${o?.what}:${o?.on}`),
        Promise.resolve()
      ),
    }),
    NativePush: plugin("push", {
      status: () => Promise.resolve({ permission: "granted", token: TOKEN, environment: "sandbox" }),
      register: () => (calls.push("push.register"), Promise.resolve()),
      takeOpenedPath: () => Promise.resolve({}),
    }),
    NativeHealth: plugin("health", { sync: () => (calls.push("health.sync"), Promise.resolve({})) }),
    NativeWidget: plugin("widget"),
  };
  vi.stubGlobal("window", {
    Capacitor: { isNativePlatform: () => true, isPluginAvailable: (n: string) => n in plugins, registerPlugin: (n: string) => plugins[n] },
    location: { origin: "https://skylingsapp.com" },
    setInterval: () => 1,
    clearInterval: () => {},
  });
  vi.stubGlobal("document", { visibilityState: "visible", addEventListener: () => {}, removeEventListener: () => {} });
  vi.stubGlobal("fetch", async (url: string, init?: { method?: string }) => {
    const key = `${init?.method ?? "GET"} ${url}`;
    fetched.push(key);
    return (responses[key] ?? (() => new Response("{}", { status: 200 })))();
  });
});
afterEach(() => vi.unstubAllGlobals());
const settle = () => new Promise((r) => setTimeout(r, 20));

describe("the app learns who is signed in before it starts anything", () => {
  it("tells the app the account and starts push, Health and the widget for it", async () => {
    responses["GET /api/native/account"] = () => Response.json({ account: A });
    const { startNativeServices } = await import("@/lib/native-bind");
    const stop = startNativeServices();
    await settle();
    expect(calls).toContain(`account.bind:{"account":"${A}"}`);
    expect(calls).toContain("push.addListener");
    expect(calls).toContain("health.sync");
    expect(fetched).toContain("GET /api/widget/next");
    stop();
  });

  it("signed out (401 or no account): tells the app nobody, so it forgets, and starts nothing", async () => {
    const { startNativeServices } = await import("@/lib/native-bind");
    for (const answer of [() => new Response("{}", { status: 401 }), () => Response.json({ account: null })]) {
      calls = [];
      fetched = [];
      responses["GET /api/native/account"] = answer;
      startNativeServices();
      await settle();
      expect(calls).toContain("account.bind:{}");
      expect(calls.filter((c) => !c.startsWith("account."))).toEqual([]);
      expect(fetched).toEqual(["GET /api/native/account"]);
    }
  });

  it("cannot tell (server error, odd answer, offline): changes nothing and starts nothing", async () => {
    const { startNativeServices } = await import("@/lib/native-bind");
    for (const answer of [
      () => new Response("{}", { status: 500 }),
      () => Response.json({ account: "not a hash" }),
      () => Promise.reject(new Error("offline")),
    ]) {
      calls = [];
      responses["GET /api/native/account"] = answer as () => Response;
      startNativeServices();
      await settle();
      expect(calls).toEqual([]);
    }
  });

  it("starts nothing when the app cannot be told", async () => {
    responses["GET /api/native/account"] = () => Response.json({ account: A });
    (window as unknown as { Capacitor: { registerPlugin: (n: string) => unknown } }).Capacitor.registerPlugin = (n: string) =>
      n === "NativeAccount" ? { bind: () => Promise.reject(new Error("x")) } : plugin(n);
    const { startNativeServices } = await import("@/lib/native-bind");
    startNativeServices();
    await settle();
    expect(calls.filter((c) => c.startsWith("push.") || c.startsWith("health."))).toEqual([]);
  });

  it("does nothing outside the app", async () => {
    vi.stubGlobal("window", {});
    const { startNativeServices } = await import("@/lib/native-bind");
    startNativeServices()();
    await settle();
    expect(fetched).toEqual([]);
  });
});

describe("a removal the server hasn't confirmed is kept and tried again", () => {
  it("turning notifications off marks it owed, asks the phone for its token, and clears the mark only when the server says ok", async () => {
    const { turnOffNativePush } = await import("@/lib/native-push");
    responses["DELETE /api/push/native"] = () => new Response("{}", { status: 429 });
    await turnOffNativePush();
    expect(flags.pushOff).toBe(true);
    expect(flags.pending.push).toBe(true); // the rate limit left it owed
    expect(calls).toContain("push.register");
    responses["DELETE /api/push/native"] = () => new Response("{}", { status: 200 });
    await turnOffNativePush();
    expect(flags.pending.push).toBe(false);
  });

  it("on the next open, an owed removal is retried before anything else and the phone is not signed up again", async () => {
    flags = { pushOff: true, pending: { push: true, health: false } };
    const { syncNativePush } = await import("@/lib/native-push");
    syncNativePush();
    await settle();
    expect(fetched).toContain("DELETE /api/push/native");
    expect(fetched).not.toContain("POST /api/push/native");
    expect(flags.pending.push).toBe(false);
  });

  it("when it is off and nothing is owed, nothing is sent at all", async () => {
    flags = { pushOff: true, pending: { push: false, health: false } };
    const { syncNativePush } = await import("@/lib/native-push");
    syncNativePush();
    await settle();
    expect(fetched).toEqual([]);
  });

  it("a Health disconnect that the server didn't confirm is owed and retried on the next open", async () => {
    const { disconnectAppleHealth, syncAppleHealthWhenOpen } = await import("@/lib/native-health");
    responses["DELETE /api/apple-health/app-key"] = () => new Response("{}", { status: 429 });
    await disconnectAppleHealth();
    expect(flags.pending.health).toBe(true);
    responses["DELETE /api/apple-health/app-key"] = () => new Response("{}", { status: 200 });
    fetched = [];
    syncAppleHealthWhenOpen();
    await settle();
    expect(fetched).toContain("DELETE /api/apple-health/app-key");
    expect(flags.pending.health).toBe(false);
  });

  it("connecting gets the key before it asks Health, and shows the server's sentence when it refuses", async () => {
    const { connectAppleHealth } = await import("@/lib/native-health");
    responses["POST /api/apple-health/app-key"] = () => Response.json({ error: "Pick another name." }, { status: 409 });
    const r = await connectAppleHealth();
    expect(r).toEqual({ ok: false, error: "Pick another name." });
    expect(calls.filter((c) => c.startsWith("health."))).toEqual([]); // Health was never asked
  });
});
