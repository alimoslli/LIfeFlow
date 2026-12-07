import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isNativeApp, nativePlugin } from "@/lib/native-app";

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
