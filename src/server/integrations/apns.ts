import { createHash } from "node:crypto";
import { connect } from "node:http2";
import { importPKCS8, SignJWT } from "jose";

/**
 * Apple Push Notification service sender (token-based auth with a .p8 key). Unset settings = native push is off and
 * nothing errors. The device token is never logged and never put in an error. The transport is injectable for tests:
 * no real call is made anywhere but `defaultTransport`.
 */

export type ApnsConfig = { keyId: string; teamId: string; privateKey: string; bundleId: string };
export type ApnsEnvironment = "sandbox" | "production";

export function apnsConfig(env: Record<string, string | undefined> = process.env): ApnsConfig | null {
  const keyId = env.APNS_KEY_ID?.trim();
  const teamId = env.APNS_TEAM_ID?.trim();
  // A .p8 pasted into one environment line often has its line breaks written as \n.
  const privateKey = env.APNS_PRIVATE_KEY?.trim().replace(/\\n/g, "\n");
  if (!keyId || !teamId || !privateKey) return null;
  return { keyId, teamId, privateKey, bundleId: env.APNS_BUNDLE_ID?.trim() || "com.skylingsapp.app" };
}

export const apnsHost = (environment: string) => (environment === "sandbox" ? "api.sandbox.push.apple.com" : "api.push.apple.com");

/** A device token is hex (32 bytes today); the check keeps anything else out of the request path. */
export const DEVICE_TOKEN = /^[0-9a-f]{64,200}$/;

export type ApnsRequest = { host: string; path: string; headers: Record<string, string>; body: string };
export type ApnsTransport = (req: ApnsRequest) => Promise<{ status: number; reason?: string }>;

export type NativeMessage = { title: string; body: string; url: string; tag?: string };
export type NativeDevice = { token: string; environment: string };
export type NativeSender = (device: NativeDevice, msg: NativeMessage) => Promise<{ ok: boolean; gone: boolean }>;

const JWT_MAX_AGE_MS = 50 * 60_000; // Apple wants a new token between 20 and 60 minutes old
let cached: { key: string; jwt: string; at: number } | null = null;

export async function providerToken(cfg: ApnsConfig, now = Date.now()) {
  const id = `${cfg.keyId}:${cfg.teamId}:${createHash("sha256").update(cfg.privateKey).digest("hex")}`;
  if (cached && cached.key === id && now - cached.at < JWT_MAX_AGE_MS) return cached.jwt;
  const key = await importPKCS8(cfg.privateKey, "ES256");
  const jwt = await new SignJWT({})
    .setProtectedHeader({ alg: "ES256", kid: cfg.keyId })
    .setIssuer(cfg.teamId)
    .setIssuedAt(Math.floor(now / 1000))
    .sign(key);
  cached = { key: id, jwt, at: now };
  return jwt;
}
export const resetProviderToken = () => (cached = null);

/** The payload: the words are already lock-screen safe (the caller applied the Money lock); `url` is where a tap goes. */
export function apnsPayload(msg: NativeMessage) {
  return {
    aps: {
      alert: { title: msg.title.slice(0, 200), body: msg.body.slice(0, 1000) },
      sound: "default",
      ...(msg.tag ? { "thread-id": msg.tag.slice(0, 64) } : {}),
    },
    url: msg.url,
  };
}

const defaultTransport: ApnsTransport = (req) =>
  new Promise((resolve, reject) => {
    const session = connect(`https://${req.host}`);
    const done = (fn: () => void) => {
      clearTimeout(timer);
      session.close();
      fn();
    };
    const timer = setTimeout(() => done(() => reject(new Error("APNs timeout"))), 10_000);
    session.on("error", () => done(() => reject(new Error("APNs connection failed"))));
    const stream = session.request({ ":method": "POST", ":path": req.path, ...req.headers });
    let status = 0;
    let raw = "";
    stream.setEncoding("utf8");
    stream.on("response", (h) => (status = Number(h[":status"] ?? 0)));
    stream.on("data", (c: string) => (raw += c.slice(0, 1000)));
    stream.on("error", () => done(() => reject(new Error("APNs request failed"))));
    stream.on("end", () =>
      done(() => {
        let reason: string | undefined;
        try {
          reason = (JSON.parse(raw) as { reason?: string }).reason;
        } catch {}
        resolve({ status, reason });
      }),
    );
    stream.end(req.body);
  });

/** The real sender, or null when APNs isn't set up. A 410 or BadDeviceToken marks the token gone; every failure is just `ok: false`. */
export function apnsSender(opts: { env?: Record<string, string | undefined>; transport?: ApnsTransport; now?: () => number } = {}): NativeSender | null {
  const cfg = apnsConfig(opts.env);
  if (!cfg) return null;
  const transport = opts.transport ?? defaultTransport;
  return async (device, msg) => {
    if (!DEVICE_TOKEN.test(device.token)) return { ok: false, gone: true };
    const now = opts.now?.() ?? Date.now();
    try {
      const headers: Record<string, string> = {
        authorization: `bearer ${await providerToken(cfg, now)}`,
        "apns-topic": cfg.bundleId,
        "apns-push-type": "alert",
        "apns-priority": "10",
        "apns-expiration": String(Math.floor(now / 1000) + 6 * 3600),
        "content-type": "application/json",
      };
      // one notification per tag at a time on the phone, like the web push tag (the collapse id is 64 bytes at most)
      if (msg.tag) headers["apns-collapse-id"] = createHash("sha256").update(msg.tag).digest("hex").slice(0, 32);
      const r = await transport({ host: apnsHost(device.environment), path: `/3/device/${device.token}`, headers, body: JSON.stringify(apnsPayload(msg)) });
      if (r.status === 403 && r.reason === "ExpiredProviderToken") resetProviderToken();
      return { ok: r.status === 200, gone: r.status === 410 || (r.status === 400 && r.reason === "BadDeviceToken") };
    } catch {
      return { ok: false, gone: false };
    }
  };
}
