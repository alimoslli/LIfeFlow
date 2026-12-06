import { generateKeyPairSync } from "node:crypto";
import { decodeJwt, decodeProtectedHeader } from "jose";
import { beforeEach, describe, expect, it } from "vitest";
import { apnsConfig, apnsHost, apnsPayload, apnsSender, resetProviderToken, type ApnsRequest } from "@/server/integrations/apns";

const pem = generateKeyPairSync("ec", { namedCurve: "P-256" }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
const env = { APNS_KEY_ID: "KEY1234567", APNS_TEAM_ID: "TEAM123456", APNS_PRIVATE_KEY: pem.replace(/\n/g, "\\n") };
const TOKEN = "ab".repeat(32);

function fake(status = 200, reason?: string) {
  const calls: ApnsRequest[] = [];
  return { calls, transport: async (r: ApnsRequest) => (calls.push(r), { status, reason }) };
}

beforeEach(resetProviderToken);

describe("APNs sender", () => {
  it("is off without its settings and nothing errors", () => {
    expect(apnsConfig({})).toBeNull();
    expect(apnsConfig({ APNS_KEY_ID: "x", APNS_TEAM_ID: "y" })).toBeNull();
    expect(apnsSender({ env: {} })).toBeNull();
  });

  it("defaults the bundle id and reads a key written with \\n", () => {
    const c = apnsConfig(env)!;
    expect(c.bundleId).toBe("com.skylingsapp.app");
    expect(c.privateKey).toContain("\n");
    expect(apnsConfig({ ...env, APNS_BUNDLE_ID: "com.example.x" })!.bundleId).toBe("com.example.x");
  });

  it("picks the host by environment and sends the alert, link and a signed token", async () => {
    const f = fake();
    const send = apnsSender({ env, transport: f.transport, now: () => 1_800_000_000_000 })!;
    expect(await send({ token: TOKEN, environment: "sandbox" }, { title: "Rent", body: "Due Friday", url: "/bills", tag: "bill-1" })).toEqual({
      ok: true,
      gone: false,
    });
    await send({ token: TOKEN, environment: "production" }, { title: "a", body: "b", url: "/" });
    expect(f.calls.map((c) => c.host)).toEqual([apnsHost("sandbox"), apnsHost("production")]);
    expect(apnsHost("sandbox")).toBe("api.sandbox.push.apple.com");
    expect(apnsHost("production")).toBe("api.push.apple.com");
    const c = f.calls[0];
    expect(c.path).toBe(`/3/device/${TOKEN}`);
    expect(c.headers).toMatchObject({ "apns-topic": "com.skylingsapp.app", "apns-push-type": "alert", "apns-priority": "10" });
    expect(JSON.parse(c.body)).toEqual({ aps: { alert: { title: "Rent", body: "Due Friday" }, sound: "default", "thread-id": "bill-1" }, url: "/bills" });
    const jwt = c.headers.authorization.replace("bearer ", "");
    expect(decodeProtectedHeader(jwt)).toMatchObject({ alg: "ES256", kid: "KEY1234567" });
    expect(decodeJwt(jwt)).toMatchObject({ iss: "TEAM123456", iat: 1_800_000_000 });
  });

  it("reuses the signed token for under an hour and makes a new one after", async () => {
    const f = fake();
    let t = 1_800_000_000_000;
    const send = apnsSender({ env, transport: f.transport, now: () => t })!;
    const m = { title: "a", body: "b", url: "/" };
    await send({ token: TOKEN, environment: "production" }, m);
    t += 49 * 60_000;
    await send({ token: TOKEN, environment: "production" }, m);
    t += 5 * 60_000;
    await send({ token: TOKEN, environment: "production" }, m);
    const [a, b, c] = f.calls.map((x) => x.headers.authorization);
    expect(a).toBe(b);
    expect(c).not.toBe(a);
  });

  it("calls a 410 or BadDeviceToken gone, and other failures not gone", async () => {
    const run = async (status: number, reason?: string) => {
      const f = fake(status, reason);
      return apnsSender({ env, transport: f.transport })!({ token: TOKEN, environment: "production" }, { title: "a", body: "b", url: "/" });
    };
    expect(await run(410, "Unregistered")).toEqual({ ok: false, gone: true });
    expect(await run(400, "BadDeviceToken")).toEqual({ ok: false, gone: true });
    expect(await run(400, "DeviceTokenNotForTopic")).toEqual({ ok: false, gone: false });
    expect(await run(429, "TooManyRequests")).toEqual({ ok: false, gone: false });
    expect(await run(500)).toEqual({ ok: false, gone: false });
    const boom = apnsSender({ env, transport: async () => Promise.reject(new Error("net")) })!;
    expect(await boom({ token: TOKEN, environment: "production" }, { title: "a", body: "b", url: "/" })).toEqual({ ok: false, gone: false });
  });

  it("never puts a malformed token into a request path", async () => {
    const f = fake();
    const r = await apnsSender({ env, transport: f.transport })!({ token: "../../x", environment: "production" }, { title: "a", body: "b", url: "/" });
    expect(r.ok).toBe(false);
    expect(f.calls).toHaveLength(0);
  });

  it("payload leaves out the thread when there is no tag", () => {
    expect(apnsPayload({ title: "a", body: "b", url: "/x" }).aps).toEqual({ alert: { title: "a", body: "b" }, sound: "default" });
  });
});
