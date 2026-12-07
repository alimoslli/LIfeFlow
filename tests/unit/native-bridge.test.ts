import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isNativeApp, nativePlugin, reasonFromReturnUrl } from "@/lib/native-app";

/** What the iPhone app really injects (native-bridge.js): no registerPlugin, plugins listed in PluginHeaders. */
function realBridge(names: string[]) {
  const nativePromise = vi.fn(async (plugin: string, method: string, options?: Record<string, unknown>) => ({ plugin, method, options }));
  const remove = vi.fn();
  const addListener = vi.fn(() => ({ remove }));
  (window as unknown as { Capacitor: unknown }).Capacitor = {
    isNativePlatform: () => true,
    isPluginAvailable: () => false, // core never registered anything on the page
    nativePromise,
    addListener,
    PluginHeaders: names.map((name) => ({ name, methods: [] })),
  };
  return { nativePromise, addListener, remove };
}

beforeEach(() => vi.stubGlobal("window", {}));
afterEach(() => vi.unstubAllGlobals());

describe("native plugins over the app's own bridge (no @capacitor/core on the page)", () => {
  it("finds a registered plugin and calls it with nativePromise", async () => {
    const { nativePromise } = realBridge(["NativeHealth", "NativeAuth"]);
    expect(isNativeApp()).toBe(true);
    const health = nativePlugin("NativeHealth");
    expect(health).toBeDefined();
    await expect(health!.status()).resolves.toEqual({ plugin: "NativeHealth", method: "status", options: {} });
    await health!.connect({ key: "k" });
    expect(nativePromise).toHaveBeenLastCalledWith("NativeHealth", "connect", { key: "k" });
  });

  it("returns nothing for a plugin the app did not register", () => {
    realBridge(["NativeHealth"]);
    expect(nativePlugin("NativeWidget")).toBeUndefined();
  });

  it("is never a thenable, so awaiting the plugin does not call native", async () => {
    const { nativePromise } = realBridge(["NativePush"]);
    const push = nativePlugin("NativePush");
    expect((push as unknown as { then?: unknown }).then).toBeUndefined();
    await Promise.resolve(push);
    expect(nativePromise).not.toHaveBeenCalled();
  });

  it("adds listeners through the bridge and can remove them", async () => {
    const { addListener, remove } = realBridge(["NativePush"]);
    const fn = vi.fn();
    const sub = await (nativePlugin("NativePush")!.addListener as unknown as (e: string, f: unknown) => Promise<{ remove: () => void }>)("token", fn);
    expect(addListener).toHaveBeenCalledWith("NativePush", "token", fn);
    sub.remove();
    expect(remove).toHaveBeenCalled();
  });

  it("outside the app there is no plugin", () => {
    expect(isNativeApp()).toBe(false);
    expect(nativePlugin("NativeHealth")).toBeUndefined();
  });
});

describe("the plugin stand-in never calls the phone by accident", () => {
  it("answers no symbol, toJSON, constructor or $$typeof", () => {
    const { nativePromise } = realBridge(["NativeWidget"]);
    const w = nativePlugin("NativeWidget") as unknown as Record<string | symbol, unknown>;
    expect(w[Symbol.iterator]).toBeUndefined();
    expect(w.toJSON).toBeUndefined();
    expect(w.constructor).toBeUndefined();
    expect(w.$$typeof).toBeUndefined();
    expect(JSON.stringify(w)).toBe("{}");
    expect(nativePromise).not.toHaveBeenCalled();
  });

  it("has no addListener when the bridge has none", () => {
    realBridge(["NativePush"]);
    delete (window as unknown as { Capacitor: { addListener?: unknown } }).Capacitor.addListener;
    expect(nativePlugin("NativePush")!.addListener).toBeUndefined();
  });

  it("uses registerPlugin when the page has it", () => {
    const plugin = { status: vi.fn() };
    (window as unknown as { Capacitor: unknown }).Capacitor = {
      isNativePlatform: () => true,
      isPluginAvailable: (n: string) => n === "NativeHealth",
      registerPlugin: () => plugin,
    };
    expect(nativePlugin("NativeHealth")).toBe(plugin);
  });
});

describe("the App Store app counts as installed", () => {
  it("is standalone by its user agent, so it is never asked to add itself to the Home Screen", async () => {
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 LifeFlowApp",
    });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    const { standalone } = await import("@/lib/push-client");
    expect(standalone()).toBe(true);
  });

  it("Safari on an iPhone is not installed", async () => {
    vi.stubGlobal("navigator", {
      userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1",
    });
    vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) });
    const { standalone } = await import("@/lib/push-client");
    expect(standalone()).toBe(false);
  });
});

describe("why Google's sheet ended without a code", () => {
  it("names two-step and link accounts, so the sign-in page says what to do", () => {
    expect(reasonFromReturnUrl("https://lifeflowweb.com/app-return?error=two-step")).toBe("google-two-step");
    expect(reasonFromReturnUrl("https://skylingsapp.com/app-return?error=link")).toBe("google-link");
  });
  it("anything else is a plain failure, and another host never counts", () => {
    expect(reasonFromReturnUrl("https://lifeflowweb.com/app-return")).toBe("google-failed");
    expect(reasonFromReturnUrl("https://evil.example/app-return?error=two-step")).toBe("google-failed");
    expect(reasonFromReturnUrl("not a url")).toBe("google-failed");
  });
});
