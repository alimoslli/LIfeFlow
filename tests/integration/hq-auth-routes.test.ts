import { createHash, generateKeyPairSync, randomBytes, randomUUID, type KeyObject } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { closeDb, getDb } from "@/server/db/client";
import { auditEvents, authChallenges, passkeys, sessions, users } from "@/server/db/schema";
import { withUser } from "@/server/db/with-user";
import { createSession } from "@/server/auth/sessions";
import { mintHqHandoff } from "@/server/auth/hq-handoff";
import { makeUser } from "../helpers";

// The real route handlers, the real session layer and the real database: only the request's headers and cookie jar are made up.
const h = vi.hoisted(() => ({ headers: new Headers(), jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
  headers: async () => h.headers,
  cookies: async () => ({
    get: (n: string) => (h.jar.has(n) ? { name: n, value: h.jar.get(n)! } : undefined),
    set: (n: string, v: string) => void (v === "" ? h.jar.delete(n) : h.jar.set(n, v)),
    delete: (n: string) => void h.jar.delete(n),
  }),
}));
const route = await import("@/app/api/hq-auth/[step]/route");

const HQ_HOST = "hq.skylingsapp.com";
const HQ = `https://${HQ_HOST}`;
const APP_HOST = "app.skylingsapp.com";
const saved = { ...process.env };
beforeAll(() => {
  Object.assign(process.env, { APP_URL: `https://${APP_HOST}`, WEBAUTHN_RP_ID: "skylingsapp.com", HQ_HOST });
});
afterAll(async () => {
  process.env = saved;
  await closeDb();
});

const db = () => getDb();
const idOf = (t: string) => createHash("sha256").update(t).digest("hex");
let ip = "";
function on(host: string, extra: Record<string, string> = {}) {
  h.headers = new Headers({ host, "user-agent": "vitest iPhone", "x-real-ip": ip, ...extra });
}
beforeEach(() => {
  h.jar.clear();
  ip = `10.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}`;
  on(HQ_HOST, { origin: HQ });
});

const post = (step: string, body?: unknown) =>
  route.POST(
    new Request(`${HQ}/api/hq-auth/${step}`, {
      method: "POST",
      headers: { "content-type": "application/json", host: h.headers.get("host")!, ...(h.headers.get("origin") ? { origin: h.headers.get("origin")! } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    {
      params: Promise.resolve({ step }),
    },
  );
const handoff = (token: string) => {
  const form = new FormData();
  form.set("token", token);
  return route.POST(new Request(`${HQ}/api/hq-auth/handoff`, { method: "POST", body: form }), { params: Promise.resolve({ step: "handoff" }) });
};

async function person(opts: { admin?: boolean; skipped?: boolean } = {}) {
  const { user } = await makeUser("Owner");
  if (opts.admin !== false) {
    await db().update(users).set({ totpEnabledAt: new Date() }).where(eq(users.id, user.id));
    process.env.ADMIN_EMAILS = [process.env.ADMIN_EMAILS, user.email].filter(Boolean).join(",");
  }
  const s = await createSession(db(), user.id, "ua", { secondStepSkipped: opts.skipped });
  return { user, token: s.token };
}
const signedInAs = (token: string) => h.jar.set("bf_session", token);
const challengesFor = (userId: string) => db().select().from(authChallenges).where(eq(authChallenges.userId, userId));
const auditsFor = (userId: string, action: string) =>
  withUser(userId, (s) =>
    s.tx
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.userId, userId), eq(auditEvents.action, action))),
  );

describe("registering a passkey on Headquarters' address", () => {
  it("is a 404 on any other host, for every step", async () => {
    const { token } = await person();
    signedInAs(token);
    for (const host of [APP_HOST, "lifeflowweb.com", "lifeflow-x.vercel.app"]) {
      on(host, { origin: `https://${host}` });
      for (const step of ["register-options", "register-verify", "handoff"])
        expect((await post(step, { response: { id: "x" } })).status, `${host} ${step}`).toBe(404);
    }
  });
  it("is a 404 with no session, for a non-admin, and for a session that skipped our second step (and nothing is created)", async () => {
    expect((await post("register-options")).status).toBe(404);
    const plain = await person({ admin: false });
    signedInAs(plain.token);
    expect((await post("register-options")).status).toBe(404);
    expect(await challengesFor(plain.user.id)).toHaveLength(0);
    const skipped = await person({ skipped: true });
    signedInAs(skipped.token);
    expect((await post("register-options")).status).toBe(404);
    expect((await post("register-verify", { response: { id: "x" } })).status).toBe(404);
    expect(await challengesFor(skipped.user.id)).toHaveLength(0);
  });
  it("gives the full owner a challenge bound to them, in the registration cookie", async () => {
    const { user, token } = await person();
    signedInAs(token);
    const r = await post("register-options");
    expect(r.status).toBe(200);
    expect(((await r.json()) as { options: { rp: { id: string } } }).options.rp.id).toBe("skylingsapp.com");
    expect(h.jar.get("lf_pk_reg")).toBeTruthy();
    const rows = await challengesFor(user.id);
    expect(rows).toHaveLength(1);
    expect(rows[0].purpose).toBe("passkey-register");
  });
  it("refuses a cross-host Origin with 403", async () => {
    const { token } = await person();
    signedInAs(token);
    on(HQ_HOST, { origin: "https://evil.example" });
    expect((await post("register-options")).status).toBe(403);
  });
  it("refuses another person's challenge and a replay, both with 400", async () => {
    const a = await person();
    const b = await person();
    signedInAs(a.token);
    await post("register-options");
    const stolen = h.jar.get("lf_pk_reg")!;
    signedInAs(b.token);
    h.jar.set("lf_pk_reg", stolen);
    expect((await post("register-verify", { response: { id: "x" } })).status).toBe(400);
    // that token was spent by the attempt: replaying it fails too, even for its owner
    signedInAs(a.token);
    h.jar.set("lf_pk_reg", stolen);
    expect((await post("register-verify", { response: { id: "x" } })).status).toBe(400);
  });
  it("answers 429 on the 21st call in an hour", async () => {
    const { token } = await person();
    signedInAs(token);
    for (let i = 0; i < 20; i++) expect((await post("register-options")).status, `call ${i + 1}`).toBe(200);
    expect((await post("register-options")).status).toBe(429);
  });
  it("saves a real passkey made on the HQ origin and writes the audit row", async () => {
    // A tiny software authenticator (the WebAuthn check itself is the real one, not stubbed).
    const b64 = (b: Buffer) => b.toString("base64url");
    const sha = (b: Buffer | string) => createHash("sha256").update(b).digest();
    const cbor = (v: unknown): Buffer => {
      const head = (m: number, n: number) =>
        n < 24 ? Buffer.from([(m << 5) | n]) : n < 256 ? Buffer.from([(m << 5) | 24, n]) : Buffer.from([(m << 5) | 25, n >> 8, n & 255]);
      if (typeof v === "number") return v >= 0 ? head(0, v) : head(1, -1 - v);
      if (typeof v === "string") return Buffer.concat([head(3, Buffer.byteLength(v)), Buffer.from(v)]);
      if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
      const entries = v instanceof Map ? [...v.entries()] : Object.entries(v as object);
      return Buffer.concat([head(5, entries.length), ...entries.flatMap(([k, x]) => [cbor(k), cbor(x)])]);
    };
    const { publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
    const jwk = (publicKey as KeyObject).export({ format: "jwk" });
    const cred = randomBytes(32);
    const cose = cbor(
      new Map<number, unknown>([
        [1, 2],
        [3, -7],
        [-1, 1],
        [-2, Buffer.from(jwk.x!, "base64url")],
        [-3, Buffer.from(jwk.y!, "base64url")],
      ]),
    );

    const { user, token } = await person();
    signedInAs(token);
    const { options } = (await (await post("register-options")).json()) as { options: { challenge: string } };
    const clientData = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge: options.challenge, origin: HQ, crossOrigin: false }));
    const authData = Buffer.concat([
      sha("skylingsapp.com"),
      Buffer.from([0x45]),
      Buffer.from([0, 0, 0, 0]),
      Buffer.alloc(16),
      Buffer.from([0, cred.length]),
      cred,
      cose,
    ]);
    const response = {
      id: b64(cred),
      rawId: b64(cred),
      type: "public-key",
      clientExtensionResults: {},
      response: { clientDataJSON: b64(clientData), attestationObject: b64(cbor({ fmt: "none", attStmt: {}, authData })), transports: ["internal"] },
    };
    const r = await post("register-verify", { response });
    expect(r.status).toBe(200);
    expect(await db().select().from(passkeys).where(eq(passkeys.userId, user.id))).toHaveLength(1);
    expect(await auditsFor(user.id, "auth.passkey_added")).toHaveLength(1);
  });
});

describe("the hand-off post on Headquarters' address", () => {
  const toSignIn = `${HQ}/hq-sign-in?error=1`;
  it("a valid token starts a session and always offers the passkey step, even when an old-address passkey exists", async () => {
    const { user, token } = await person();
    const t1 = await mintHqHandoff(db(), user.id, token);
    const r = await handoff(t1);
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(`${HQ}/hq/passkey`);
    expect(h.jar.get("bf_session")).toBeTruthy();
    expect(h.jar.get("bf_session")).not.toBe(token);
    expect(await auditsFor(user.id, "auth.login")).toHaveLength(1);

    await db().insert(passkeys).values({
      userId: user.id,
      credentialId: randomUUID(),
      publicKey: "k",
      counter: 0,
      transports: [],
      deviceType: "singleDevice",
      backedUp: false,
      name: "x",
    });
    const r2 = await handoff(await mintHqHandoff(db(), user.id, token));
    expect(r2.headers.get("location")).toBe(`${HQ}/hq/passkey`); // that passkey may belong to the old ID: offered anyway
  });
  it("a replayed or garbage token goes back to sign-in with an error and starts no session", async () => {
    const { user, token } = await person();
    const t = await mintHqHandoff(db(), user.id, token);
    expect((await handoff(t)).status).toBe(303);
    h.jar.clear();
    for (const bad of [t, "garbage", ""]) {
      const r = await handoff(bad);
      expect(r.status).toBe(303);
      expect(r.headers.get("location")).toBe(toSignIn);
    }
    expect(h.jar.has("bf_session")).toBe(false);
    expect(await db().select().from(sessions).where(eq(sessions.userId, user.id))).toHaveLength(2); // the original and the first hand-off only
  });
  it("the 21st attempt from one address gets the same redirect, even with a good token", async () => {
    const { user, token } = await person();
    for (let i = 0; i < 20; i++) await handoff("garbage");
    const r = await handoff(await mintHqHandoff(db(), user.id, token));
    expect(r.status).toBe(303);
    expect(r.headers.get("location")).toBe(toSignIn);
    expect(h.jar.has("bf_session")).toBe(false);
  });
});
