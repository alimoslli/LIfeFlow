import { beforeAll, describe, expect, it } from "vitest";
import { APPLE_ROOT_CA_G3_SHA256, AppleJwsError, readNotification, readSignedTransaction, verifyAppleJws } from "@/server/integrations/app-store";
import { makeChain, newOtid, notification, sign, txPayload, type Chain } from "../apple-jws";

let chain: Chain;
let other: Chain;
beforeAll(() => {
  chain = makeChain();
  other = makeChain();
});
const opts = () => ({ roots: [chain.rootFingerprint] });
const TOKEN = "11111111-2222-4333-8444-555555555555";

describe("Apple JWS verification", () => {
  it("accepts a valid chain and returns a typed transaction", () => {
    const t = readSignedTransaction(sign(chain, txPayload({ otid: "123", token: TOKEN })), opts());
    expect(t).toMatchObject({ originalTransactionId: "123", environment: "sandbox", appAccountToken: TOKEN, productId: "skylings.pro.monthly" });
  });
  it("refuses a chain that doesn't end at the pinned root", () => {
    expect(() => verifyAppleJws(sign(other, txPayload({ otid: "1", token: TOKEN })), opts())).toThrow(AppleJwsError);
  });
  it("the default pin is Apple's, so a made-up chain is refused", () => {
    expect(APPLE_ROOT_CA_G3_SHA256).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    expect(() => verifyAppleJws(sign(chain, txPayload({ otid: "1" })))).toThrow("untrusted root");
  });
  it("refuses another app's bundle", () => {
    expect(() => readSignedTransaction(sign(chain, txPayload({ otid: "1", bundleId: "com.evil.app" })), opts())).toThrow("wrong app");
  });
  it("refuses a tampered payload", () => {
    const [h, , s] = sign(chain, txPayload({ otid: "1", token: TOKEN })).split(".");
    const forged = Buffer.from(JSON.stringify(txPayload({ otid: "2", token: TOKEN }))).toString("base64url");
    expect(() => verifyAppleJws(`${h}.${forged}.${s}`, opts())).toThrow("bad signature");
  });
  it("refuses a token signed by a key that isn't the leaf's", () => {
    const forged = sign({ ...chain, leafKeyPem: other.leafKeyPem }, txPayload({ otid: "1" }));
    expect(() => verifyAppleJws(forged, opts())).toThrow("bad signature");
  });
  it("refuses a leaf not signed by the intermediate, and an intermediate not signed by the root", () => {
    expect(() => verifyAppleJws(sign({ ...chain, x5c: [other.x5c[0], chain.x5c[1], chain.x5c[2]] }, {}), opts())).toThrow("leaf not signed");
    expect(() => verifyAppleJws(sign({ ...chain, x5c: [chain.x5c[0], other.x5c[1], chain.x5c[2]] }, {}), opts())).toThrow("intermediate not signed");
  });
  it("refuses expired and not-yet-valid certificates", () => {
    const farFuture = new Date(Date.now() + 20 * 365 * 86_400_000);
    expect(() => verifyAppleJws(sign(chain, {}), { ...opts(), now: farFuture })).toThrow("not valid now");
    expect(() => verifyAppleJws(sign(chain, {}), { ...opts(), now: new Date(Date.now() - 86_400_000 * 2) })).toThrow("not valid now");
  });
  it("refuses a leaf without Apple's marker", () => {
    const plain = makeChain({ leafOid: false });
    expect(() => verifyAppleJws(sign(plain, {}), { roots: [plain.rootFingerprint] })).toThrow("receipt-signing");
  });
  it("refuses an RSA leaf signed RS256 under an ES256 header, with Apple's OID hidden inside another extension (the reviewer's forgery)", () => {
    const forged = makeChain({ rsaLeaf: true, hiddenOid: true });
    expect(() => verifyAppleJws(sign(forged, { hi: 1 }), { roots: [forged.rootFingerprint] })).toThrow(AppleJwsError);
  });
  it("refuses an RSA leaf even with the real marker extension, and a hidden marker with an EC leaf", () => {
    const rsa = makeChain({ rsaLeaf: true });
    expect(() => verifyAppleJws(sign(rsa, {}), { roots: [rsa.rootFingerprint] })).toThrow("P-256");
    const hidden = makeChain({ hiddenOid: true });
    expect(() => verifyAppleJws(sign(hidden, {}), { roots: [hidden.rootFingerprint] })).toThrow("receipt-signing");
  });
  it("refuses an intermediate that isn't a CA", () => {
    const c = makeChain({ interIsCa: false });
    expect(() => verifyAppleJws(sign(c, {}), { roots: [c.rootFingerprint] })).toThrow("authority");
  });
  it("refuses a wrong algorithm, a missing chain, and junk", () => {
    expect(() => verifyAppleJws(sign(chain, {}, { alg: "none" }), opts())).toThrow("bad algorithm");
    expect(() => verifyAppleJws(sign(chain, {}, { x5c: [] }), opts())).toThrow("bad chain");
    expect(() => verifyAppleJws("a.b", opts())).toThrow(AppleJwsError);
    expect(() => verifyAppleJws(42, opts())).toThrow(AppleJwsError);
  });
  it("refuses a bad environment and a non-subscription", () => {
    expect(() => readSignedTransaction(sign(chain, txPayload({ otid: "1", env: "Xcode" })), opts())).toThrow("bad environment");
    expect(() => readSignedTransaction(sign(chain, { ...txPayload({ otid: "1" }), type: "Consumable" }), opts())).toThrow("not a subscription");
  });
  it("reads a notification with its transaction and renewal info, and refuses another app's", () => {
    const otid = newOtid();
    const n = readNotification(
      notification(chain, "DID_FAIL_TO_RENEW", txPayload({ otid, token: TOKEN }), {
        subtype: "GRACE_PERIOD",
        renewal: { autoRenewStatus: 1, gracePeriodExpiresDate: Date.now() + 86_400_000, originalTransactionId: otid },
      }),
      opts(),
    );
    expect(n).toMatchObject({ type: "DID_FAIL_TO_RENEW", subtype: "GRACE_PERIOD", renewal: { autoRenew: true } });
    expect(() => readNotification(notification(chain, "DID_RENEW", txPayload({ otid, bundleId: "com.evil.app" })), opts())).toThrow("wrong app");
  });
  it("answers a malformed header, payload or notification body with its own refusal, never a crash", () => {
    const e = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
    for (const bad of [`${e(null)}.${e({})}.AAAA`, `${e([])}.${e({})}.AAAA`, `${e("x")}.${e({})}.AAAA`])
      expect(() => verifyAppleJws(bad, opts())).toThrow(AppleJwsError);
    expect(() => readSignedTransaction(sign(chain, null), opts())).toThrow(AppleJwsError);
    expect(() => readSignedTransaction(sign(chain, []), opts())).toThrow(AppleJwsError);
    expect(() => readNotification(sign(chain, { notificationUUID: "11111111-2222-4333-8444-555555555555", notificationType: "X", data: 5 }), opts())).toThrow(
      AppleJwsError,
    );
    expect(() =>
      readNotification(
        sign(chain, {
          notificationUUID: "11111111-2222-4333-8444-555555555555",
          notificationType: "X",
          data: { bundleId: "com.skylingsapp.app", environment: "Sandbox", signedTransactionInfo: 7 },
        }),
        opts(),
      ),
    ).toThrow(AppleJwsError);
  });
});
