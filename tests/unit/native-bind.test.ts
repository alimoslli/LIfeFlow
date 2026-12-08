import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type Fn = (o?: Record<string, unknown>) => Promise<unknown>;
const TOKEN = "ab".repeat(32);
const A = "a".repeat(24);
const B = "b".repeat(24);

let calls: string[];
let flags: { pushOff: boolean; pending: { health: boolean }; owedToken: string | null };
let bound: string | null;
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
  flags = { pushOff: false, pending: { health: false }, owedToken: null };
  bound = A;
  responses = {};
  const plugins: Record<string, unknown> = {
    NativeAccount: plugin("account", {
      check: (o) => Promise.resolve({ changed: (o?.account ?? null) !== bound }),
      bind: (o) => (calls.push(`account.bind:${JSON.stringify(o)}`), Promise.resolve({})),
      setOwedToken: (o) => (
        (flags.owedToken = (o?.token as string) ?? null),
        calls.push(`account.setOwedToken:${o?.token ? "token" : "none"}`),
        Promise.resolve()
      ),
      flags: () => Promise.resolve(flags),
      setPushOff: (o) => ((flags.pushOff = o?.off === true), calls.push(`account.setPushOff:${o?.off}`), Promise.resolve()),
      setPending: (o) => ((flags.pending[o?.what as "health"] = o?.on === true), calls.push(`account.setPending:${o?.what}:${o?.on}`), Promise.resolve()),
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
    calls.push(`fetch:${key}`);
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
      // only the one removal of this phone's token; no sync of anything, and no widget or Health request
      expect(fetched.filter((f) => f !== "GET /api/native/account")).toEqual(["DELETE /api/push/native"]);
      expect(calls.filter((c) => c.startsWith("health.") || c.startsWith("widget."))).toEqual([]);
      bound = A;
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
      expect(calls.filter((c) => c !== "fetch:GET /api/native/account")).toEqual([]);
    }
  });

  it("starts nothing when the app cannot be told", async () => {
    responses["GET /api/native/account"] = () => Response.json({ account: A });
    (window as unknown as { Capacitor: { registerPlugin: (n: string) => unknown } }).Capacitor.registerPlugin = (n: string) =>
      n === "NativeAccount"
        ? { check: () => Promise.resolve({ changed: false }), flags: () => Promise.resolve(flags), bind: () => Promise.reject(new Error("x")) }
        : plugin(n);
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

describe("a phone leaves its account when the account changes, and a removal the server hasn't confirmed is kept", () => {
  it("A's session expired and B signs in: A's token comes off the server first, with no session, and only then does the phone forget", async () => {
    responses["GET /api/native/account"] = () => Response.json({ account: B });
    const { startNativeServices } = await import("@/lib/native-bind");
    startNativeServices();
    await settle();
    const del = calls.indexOf("fetch:DELETE /api/push/native");
    const bind = calls.indexOf(`account.bind:{"account":"${B}"}`);
    expect(del).toBeGreaterThan(-1);
    expect(bind).toBeGreaterThan(del); // removed before anything is wiped
    expect(flags.owedToken).toBeNull(); // the server said ok, so nothing is owed
  });

  it("signed out with an account still bound: the same removal happens first", async () => {
    responses["GET /api/native/account"] = () => new Response("{}", { status: 401 });
    const { startNativeServices } = await import("@/lib/native-bind");
    startNativeServices();
    await settle();
    expect(calls.indexOf("fetch:DELETE /api/push/native")).toBeGreaterThan(-1);
    expect(calls.indexOf("account.bind:{}")).toBeGreaterThan(calls.indexOf("fetch:DELETE /api/push/native"));
  });

  it("the same account: nothing is removed", async () => {
    responses["GET /api/native/account"] = () => Response.json({ account: A });
    const { startNativeServices } = await import("@/lib/native-bind");
    startNativeServices();
    await settle();
    expect(fetched).not.toContain("DELETE /api/push/native");
  });

  it("a server that doesn't confirm leaves the token owed, in the phone's own storage, and every open tries again", async () => {
    responses["GET /api/native/account"] = () => Response.json({ account: B });
    responses["DELETE /api/push/native"] = () => new Response("{}", { status: 429 });
    const { startNativeServices } = await import("@/lib/native-bind");
    startNativeServices();
    await settle();
    expect(flags.owedToken).toBe(TOKEN); // still owed, for no account in particular
    bound = B; // the phone forgot A and is bound to B now
    responses["DELETE /api/push/native"] = () => new Response("{}", { status: 200 });
    fetched = [];
    startNativeServices();
    await settle();
    expect(fetched).toContain("DELETE /api/push/native");
    expect(flags.owedToken).toBeNull();
  });

  it("turning notifications off asks the phone for its token, works with no session, and clears the mark only when the server says ok", async () => {
    const { turnOffNativePush } = await import("@/lib/native-push");
    responses["DELETE /api/push/native"] = () => new Response("{}", { status: 429 });
    await turnOffNativePush();
    expect(flags.pushOff).toBe(true);
    expect(flags.owedToken).toBe(TOKEN);
    expect(calls).toContain("push.register");
    responses["DELETE /api/push/native"] = () => new Response("{}", { status: 200 });
    await turnOffNativePush();
    expect(flags.owedToken).toBeNull();
  });

  it("when notifications are off and nothing is owed, nothing is sent at all", async () => {
    flags = { pushOff: true, pending: { health: false }, owedToken: null };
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

describe("when the account check runs", () => {
  const asks = () => fetched.filter((f) => f === "GET /api/native/account").length;

  it("signed out on load: nothing starts; signing in (a page change to Today) starts once; then never twice", async () => {
    const { ensureNativeServices, stopNativeServices } = await import("@/lib/native-bind");
    stopNativeServices();
    responses["GET /api/native/account"] = () => Response.json({ account: null });
    ensureNativeServices("/login", "load");
    await settle();
    expect(fetched).not.toContain("GET /api/widget/next");

    responses["GET /api/native/account"] = () => Response.json({ account: A });
    ensureNativeServices("/", "nav");
    await settle();
    expect(fetched).toContain("GET /api/widget/next");
    expect(calls).toContain("health.sync");

    const n = asks();
    ensureNativeServices("/money", "nav");
    ensureNativeServices("/money", "return");
    await settle();
    expect(asks()).toBe(n);
    stopNativeServices();
  });

  it("a cold load on /login with an account still bound cleans up: the token comes off the server and the app forgets (bind {}) once", async () => {
    const { ensureNativeServices, stopNativeServices } = await import("@/lib/native-bind");
    stopNativeServices();
    bound = A;
    responses["GET /api/native/account"] = () => new Response("{}", { status: 401 });
    ensureNativeServices("/login", "load");
    await settle();
    expect(fetched.filter((f) => f === "DELETE /api/push/native").length).toBe(1);
    expect(calls.filter((c) => c === "account.bind:{}").length).toBe(1);
    stopNativeServices();
  });

  it("moving between signed-out pages never asks again", async () => {
    const { ensureNativeServices, stopNativeServices } = await import("@/lib/native-bind");
    stopNativeServices();
    responses["GET /api/native/account"] = () => Response.json({ account: null });
    ensureNativeServices("/login", "load");
    await settle();
    expect(asks()).toBe(1);
    for (const p of ["/signup", "/forgot-password", "/login", "/waitlist"]) ensureNativeServices(p, "nav");
    await settle();
    expect(asks()).toBe(1);
    stopNativeServices();
  });

  it("a return to the app asks at most once every 30 seconds", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const { ensureNativeServices, stopNativeServices } = await import("@/lib/native-bind");
      stopNativeServices();
      responses["GET /api/native/account"] = () => Response.json({ account: null });
      ensureNativeServices("/login", "return");
      await settle();
      ensureNativeServices("/login", "return");
      await settle();
      expect(asks()).toBe(1);
      vi.setSystemTime(Date.now() + 31_000);
      ensureNativeServices("/login", "return");
      await settle();
      expect(asks()).toBe(2);
      stopNativeServices();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("sign-out stops the services, so the next person starts afresh", () => {
  it("A starts once, signs out (nothing left running), B signs in: bind with B, started once", async () => {
    const { ensureNativeServices, stopNativeServices } = await import("@/lib/native-bind");
    stopNativeServices();
    responses["GET /api/native/account"] = () => Response.json({ account: A });
    ensureNativeServices("/", "load");
    await settle();
    expect(calls).toContain(`account.bind:{"account":"${A}"}`);

    stopNativeServices();
    calls = [];
    fetched = [];
    responses["GET /api/native/account"] = () => Response.json({ account: B });
    ensureNativeServices("/", "nav");
    await settle();
    expect(calls).toContain(`account.bind:{"account":"${B}"}`);
    expect(fetched.filter((f) => f === "GET /api/native/account").length).toBe(1);
    expect(fetched.filter((f) => f === "GET /api/widget/next").length).toBe(1);
    stopNativeServices();
  });

  it("a sign-out while a start is still checking the account leaves nothing running", async () => {
    const { ensureNativeServices, stopNativeServices } = await import("@/lib/native-bind");
    stopNativeServices();
    let answer: (r: Response) => void = () => {};
    responses["GET /api/native/account"] = () => new Promise<Response>((r) => (answer = r));
    ensureNativeServices("/", "load");
    stopNativeServices(); // signs out before the check answers
    answer(Response.json({ account: A }));
    await settle();
    expect(fetched).not.toContain("GET /api/widget/next");
    expect(calls).not.toContain("health.sync");
    // and the next sign-in still starts
    responses["GET /api/native/account"] = () => Response.json({ account: A });
    ensureNativeServices("/", "nav");
    await settle();
    expect(fetched).toContain("GET /api/widget/next");
    stopNativeServices();
  });
});

describe("a password change or 'sign out others' on this phone (phonesReset)", () => {
  it("forgets the dead Health key and sends this phone's notification token again at once, not at the next cold launch", async () => {
    responses["GET /api/native/account"] = () => Response.json({ account: A });
    let onToken: ((e: Record<string, unknown>) => void) | null = null;
    const push = (window as unknown as { Capacitor: { registerPlugin: (n: string) => Record<string, unknown> } }).Capacitor.registerPlugin("NativePush");
    push.addListener = (name: string, fn: (e: Record<string, unknown>) => void) => (name === "token" && (onToken = fn), Promise.resolve({ remove() {} }));
    const { ensureNativeServices, restartAfterPhonesReset, stopNativeServices } = await import("@/lib/native-bind");
    stopNativeServices();
    ensureNativeServices("/", "load");
    await settle();
    onToken!({ token: TOKEN, environment: "production" });
    await settle();
    onToken!({ token: TOKEN, environment: "production" });
    await settle();
    expect(fetched.filter((f) => f === "POST /api/push/native")).toHaveLength(1); // the same token isn't sent twice

    calls = [];
    fetched = [];
    await restartAfterPhonesReset();
    await settle();
    expect(calls).toContain("health.disconnect");
    expect(fetched).toContain("DELETE /api/apple-health/app-key");
    expect(calls).toContain("push.register");
    onToken!({ token: TOKEN, environment: "production" });
    await settle();
    expect(fetched.filter((f) => f === "POST /api/push/native")).toHaveLength(1); // sent again after the reset
    stopNativeServices();
  });
});
