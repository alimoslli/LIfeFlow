import { createRequire } from "node:module";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { macAppDownloadUrl, macAppLatest, MAC_APP_PLACEHOLDER, macShowLink } from "@/lib/mac-app";
import { OLDER_APP, withFallbacks } from "@/components/desktop/bridge";

const calm = createRequire(import.meta.url)(path.resolve(import.meta.dirname, "../../desktop/src/calm.cjs")) as {
  parseShowLink: (raw: string) => Record<string, boolean> | null;
};
describe("the On your Mac door", () => {
  it("builds exact show links, and the shell reads every one of them back the way it was meant", () => {
    expect(macShowLink({ skyling: true, box: true })).toBe("lifeflow://show?skyling=1&box=1");
    expect(macShowLink({ top: false })).toBe("lifeflow://show?top=0");
    for (const choice of [{ skyling: true }, { skyling: false }, { box: true }, { box: false }, { top: true }, { top: false }] as const) {
      const got = calm.parseShowLink(macShowLink(choice));
      expect(got).not.toBeNull();
      expect(Object.values(got!)).toEqual([Object.values(choice)[0]]);
    }
  });

  it("the download address is the placeholder until an https address is set", () => {
    expect(macAppDownloadUrl(undefined)).toBe(MAC_APP_PLACEHOLDER);
    expect(macAppDownloadUrl("javascript:alert(1)")).toBe(MAC_APP_PLACEHOLDER);
    expect(macAppDownloadUrl("http://example.com/a.zip")).toBe(MAC_APP_PLACEHOLDER);
    expect(macAppDownloadUrl("https://example.com/Skylings.zip")).toBe("https://example.com/Skylings.zip");
  });
});

describe("an older copy of the app", () => {
  it("still gets harmless fallbacks for every call the box makes, including the live nudge between windows", () => {
    const b = withFallbacks({});
    for (const k of Object.keys(OLDER_APP)) expect(typeof (b as unknown as Record<string, unknown>)[k]).toBe("function");
    const heard = vi.fn();
    expect(() => {
      b.hide();
      b.notifyChanged();
      b.onChanged(heard)();
    }).not.toThrow();
    expect(heard).not.toHaveBeenCalled();
  });
  it("uses the shell's own nudge calls when it has them", () => {
    const notifyChanged = vi.fn();
    const off = vi.fn();
    const b = withFallbacks({ notifyChanged, onChanged: () => off });
    b.notifyChanged();
    b.onChanged(() => {})();
    expect(notifyChanged).toHaveBeenCalledOnce();
    expect(off).toHaveBeenCalledOnce();
  });
});

describe("the Mac app's version file", () => {
  const sha = "a".repeat(64);
  const file = (over: Record<string, unknown> = {}) =>
    JSON.stringify({ version: "0.3.0", url: "https://abc123.public.blob.vercel-storage.com/Skylings-0.3.0.zip", sha256: sha, size: 1000, ...over });
  it("is served only when every field is right and the host is a Blob store or this site", () => {
    expect(macAppLatest(file(), "https://lifeflowweb.com")).toMatchObject({ version: "0.3.0", size: 1000 });
    expect(macAppLatest(file({ url: "https://lifeflowweb.com/x.zip" }), "https://lifeflowweb.com")).not.toBeNull();
    for (const bad of [
      file({ url: "http://abc123.public.blob.vercel-storage.com/a.zip" }),
      file({ url: "https://evil.example.com/a.zip" }),
      file({ url: "https://abc123.public.blob.vercel-storage.com.evil.com/a.zip" }),
      file({ sha256: "nope" }),
      file({ size: -1 }),
      file({ version: "latest" }),
      "{not json",
      "",
    ]) {
      expect(macAppLatest(bad, "https://lifeflowweb.com")).toBeNull();
    }
    expect(macAppLatest(undefined, undefined)).toBeNull();
  });
  it("the download button uses the same zip when no separate address is set", () => {
    expect(macAppDownloadUrl(undefined, file())).toBe("https://abc123.public.blob.vercel-storage.com/Skylings-0.3.0.zip");
    expect(macAppDownloadUrl("https://example.com/Skylings.zip", file())).toBe("https://example.com/Skylings.zip");
    expect(macAppDownloadUrl(undefined, "garbage")).toBe(MAC_APP_PLACEHOLDER);
  });
});
