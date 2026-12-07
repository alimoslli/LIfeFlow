import { createHash, createSign, generateKeyPairSync, randomBytes, type KeyObject } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import {
  finishPasskeyAuthentication,
  finishPasskeyRegistration,
  PasskeyError,
  relyingParty,
  startPasskeyAuthentication,
  startPasskeyRegistration,
} from "@/server/auth/passkeys";
import { closeDb, getDb } from "@/server/db/client";
import { passkeys } from "@/server/db/schema";
import { makeUser } from "../helpers";

afterAll(closeDb);
const db = () => getDb();

// The new ID (owner, 2026-12-07): rpID skylingsapp.com, the app on app. and Headquarters on hq.
const ENV = { APP_URL: "https://app.skylingsapp.com", WEBAUTHN_RP_ID: "skylingsapp.com", HQ_HOST: "hq.skylingsapp.com" };
const APP = "https://app.skylingsapp.com";
const HQ = "https://hq.skylingsapp.com";
const rp = relyingParty(`${HQ}/api/hq-auth/register-options`, ENV);

// A tiny software authenticator: just enough CBOR and COSE to answer like Face ID would.
const b64 = (b: Buffer) => b.toString("base64url");
const sha = (b: Buffer | string) => createHash("sha256").update(b).digest();
function cbor(v: unknown): Buffer {
  const head = (major: number, n: number) =>
    n < 24 ? Buffer.from([(major << 5) | n]) : n < 256 ? Buffer.from([(major << 5) | 24, n]) : Buffer.from([(major << 5) | 25, n >> 8, n & 255]);
  if (typeof v === "number") return v >= 0 ? head(0, v) : head(1, -1 - v);
  if (typeof v === "string") return Buffer.concat([head(3, Buffer.byteLength(v)), Buffer.from(v)]);
  if (Buffer.isBuffer(v)) return Buffer.concat([head(2, v.length), v]);
  const entries = v instanceof Map ? [...v.entries()] : Object.entries(v as object);
  return Buffer.concat([head(5, entries.length), ...entries.flatMap(([k, x]) => [cbor(k), cbor(x)])]);
}
function device() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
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
  const counter = (n: number) => Buffer.from([0, 0, 0, n]);
  return {
    id: b64(cred),
    register(challenge: string, origin: string, rpID = "skylingsapp.com") {
      const clientData = Buffer.from(JSON.stringify({ type: "webauthn.create", challenge, origin, crossOrigin: false }));
      const authData = Buffer.concat([sha(rpID), Buffer.from([0x45]), counter(0), Buffer.alloc(16), Buffer.from([0, cred.length]), cred, cose]);
      const attestationObject = cbor({ fmt: "none", attStmt: {}, authData });
      return {
        id: b64(cred),
        rawId: b64(cred),
        type: "public-key" as const,
        clientExtensionResults: {},
        response: { clientDataJSON: b64(clientData), attestationObject: b64(attestationObject), transports: ["internal" as const] },
      };
    },
    sign(challenge: string, origin: string, n: number, rpID = "skylingsapp.com") {
      const clientData = Buffer.from(JSON.stringify({ type: "webauthn.get", challenge, origin, crossOrigin: false }));
      const authData = Buffer.concat([sha(rpID), Buffer.from([0x05]), counter(n)]);
      const signature = createSign("SHA256")
        .update(Buffer.concat([authData, sha(clientData)]))
        .sign(privateKey);
      return {
        id: b64(cred),
        rawId: b64(cred),
        type: "public-key" as const,
        clientExtensionResults: {},
        response: { clientDataJSON: b64(clientData), authenticatorData: b64(authData), signature: b64(signature) },
      };
    },
  };
}

describe("a passkey made on Headquarters' own address", () => {
  it("registers on the HQ origin under rpID skylingsapp.com, then signs in on the HQ origin", async () => {
    const { user } = await makeUser("Owner");
    const d = device();
    const start = await startPasskeyRegistration(db(), user.id, rp);
    expect(start.options.rp.id).toBe("skylingsapp.com");
    await finishPasskeyRegistration(db(), user.id, start.token, d.register(start.options.challenge, HQ), rp, "iPhone");
    expect(await db().select().from(passkeys).where(eq(passkeys.userId, user.id))).toHaveLength(1);

    const auth = await startPasskeyAuthentication(db(), rp, "passkey-login");
    expect(auth.options.rpId).toBe("skylingsapp.com");
    const r = await finishPasskeyAuthentication(db(), "passkey-login", auth.token, d.sign(auth.options.challenge, HQ, 1), rp);
    expect(r.userId).toBe(user.id);
  });
  it("works the same when made on the app origin, and signs in on either", async () => {
    const { user } = await makeUser("Owner two");
    const d = device();
    const start = await startPasskeyRegistration(db(), user.id, rp);
    await finishPasskeyRegistration(db(), user.id, start.token, d.register(start.options.challenge, APP), rp, "Mac");
    for (const [n, origin] of [
      [1, APP],
      [2, HQ],
    ] as const) {
      const a = await startPasskeyAuthentication(db(), rp, "passkey-login");
      expect((await finishPasskeyAuthentication(db(), "passkey-login", a.token, d.sign(a.options.challenge, origin, n), rp)).userId).toBe(user.id);
    }
  });
  it("refuses any other origin, for registering and for signing in", async () => {
    const { user } = await makeUser("Owner three");
    const d = device();
    for (const bad of ["https://skylingsapp.com", "https://lifeflowweb.com", "https://evil.example"]) {
      const s = await startPasskeyRegistration(db(), user.id, rp);
      await expect(finishPasskeyRegistration(db(), user.id, s.token, d.register(s.options.challenge, bad), rp, "x")).rejects.toBeInstanceOf(PasskeyError);
    }
    const s = await startPasskeyRegistration(db(), user.id, rp);
    await finishPasskeyRegistration(db(), user.id, s.token, d.register(s.options.challenge, HQ), rp, "x");
    const a = await startPasskeyAuthentication(db(), rp, "passkey-login");
    await expect(
      finishPasskeyAuthentication(db(), "passkey-login", a.token, d.sign(a.options.challenge, "https://evil.example", 1), rp),
    ).rejects.toBeInstanceOf(PasskeyError);
  });
});
