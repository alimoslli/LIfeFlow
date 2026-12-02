import { describe, expect, it, vi } from "vitest";
import { OLDER_APP, withFallbacks } from "@/components/desktop/bridge";

describe("desktop bridge with an older app", () => {
  it("fills every call an older shell lacks, so the page never calls a missing function", async () => {
    // the first Mac build had only these five
    const moveBy = vi.fn();
    const old = withFallbacks({ setInteractive() {}, moveBy, dragEnd() {}, openInBrowser() {}, hide() {} });
    for (const key of Object.keys(OLDER_APP)) expect(typeof (old as Record<string, unknown>)[key]).toBe("function");
    expect(() => old.setName("Goldie")).not.toThrow();
    expect(() => old.showMenu()).not.toThrow();
    expect(typeof old.onTalk(() => {})).toBe("function");
    await expect(old.hintDue()).resolves.toBe(false);
    await expect(old.armMic()).resolves.toMatchObject({ ok: false });
    old.moveBy(3, 4);
    expect(moveBy).toHaveBeenCalledWith(3, 4);
  });
  it("uses the shell's own call when it has one", async () => {
    const hintDue = async () => true;
    await expect(withFallbacks({ hintDue }).hintDue()).resolves.toBe(true);
  });
});
