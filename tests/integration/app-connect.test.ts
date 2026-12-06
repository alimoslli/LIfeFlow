import { createHash, randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { afterAll, describe, expect, it } from "vitest";
import { exchangeAppCode, finishAppOAuth, mintAppCode } from "@/server/auth/app-connect";
import { sessionSkippedSecondStep, validateSession } from "@/server/auth/sessions";
import { closeDb, getDb } from "@/server/db/client";
import { authChallenges } from "@/server/db/schema";
import { makeUser } from "../helpers";

afterAll(closeDb);
const db = () => getDb();
const idOf = (t: string) => createHash("sha256").update(t).digest("hex");
const pair = () => {
  const verifier = randomBytes(32).toString("base64url");
  return { verifier, challenge: createHash("sha256").update(verifier).digest("base64url") };
};

describe("sign-in for the iPhone app", () => {
  it("trades a hashed, single-use code for a session only with the matching verifier", async () => {
    const { user } = await makeUser("App person");
    const { verifier, challenge } = pair();
    const code = await mintAppCode(db(), user.id, challenge, false);
    const [row] = await db()
      .select()
      .from(authChallenges)
      .where(eq(authChallenges.id, idOf(code)));
    expect(row).toMatchObject({ purpose: "app-code", userId: user.id });
    // a wrong verifier burns the code
    expect(await exchangeAppCode(db(), code, pair().verifier)).toBeNull();
    expect(await exchangeAppCode(db(), code, verifier)).toBeNull();
    // the right one works once
    const code2 = await mintAppCode(db(), user.id, challenge, false);
    const got = await exchangeAppCode(db(), code2, verifier);
    expect((await validateSession(db(), got!.token))?.id).toBe(user.id);
    expect(await sessionSkippedSecondStep(db(), got!.token)).toBe(false);
    expect(await exchangeAppCode(db(), code2, verifier)).toBeNull();
  });

  it("marks the session when Google's check stood in for the second step, and refuses malformed input", async () => {
    const { user } = await makeUser("App person two");
    const { verifier, challenge } = pair();
    const got = await exchangeAppCode(db(), await mintAppCode(db(), user.id, challenge, true), verifier);
    expect(await sessionSkippedSecondStep(db(), got!.token)).toBe(true);
    await expect(mintAppCode(db(), user.id, "short", false)).rejects.toThrow();
    expect(await exchangeAppCode(db(), 42, verifier)).toBeNull();
    expect(await exchangeAppCode(db(), "x", "short")).toBeNull();
  });

  it("returns only over https on the request's own site, never a custom scheme, and refuses what needs the site", async () => {
    const { user } = await makeUser("App person three");
    const { verifier, challenge } = pair();
    const o = { challenge, origin: "https://skylingsapp.com", ip: "1.2.3.4" };
    const made = await finishAppOAuth({ kind: "created", userId: user.id }, o);
    const loc = new URL(made.headers.get("location")!);
    expect(loc.origin + loc.pathname).toBe("https://skylingsapp.com/app-return");
    const code = loc.searchParams.get("code")!;
    expect((await exchangeAppCode(db(), code, verifier))?.userId).toBe(user.id);
    for (const outcome of [
      { kind: "linked", userId: user.id } as const,
      { kind: "link-required", email: "a@b.co", pendingToken: "t", expiresAt: new Date() } as const,
    ]) {
      const r = await finishAppOAuth(outcome, o);
      expect(r.headers.get("location")).toMatch(/^https:\/\/skylingsapp\.com\/app-return\?error=link$/);
    }
  });
});
