import { createPublicKey, verify, X509Certificate } from "node:crypto";

/**
 * Apple's signed messages (StoreKit 2 transactions and App Store Server Notifications V2) are JWS tokens signed by a leaf
 * certificate that Apple chains to its root in the `x5c` header. Nothing in one is believed until the whole chain, the
 * signature, the bundle and the environment check out. Pure code, no network: the root is pinned by fingerprint.
 */

export const APP_BUNDLE_ID = "com.skylingsapp.app";

/**
 * SHA-256 fingerprint of "Apple Root CA - G3" (https://www.apple.com/certificateauthority/, AppleRootCA-G3.cer), upper-case hex
 * with colons. The certificate itself arrives in each token's x5c and must match this fingerprint exactly (a pin is as strong as
 * embedding the PEM), and be self-signed.
 * TODO(owner / LF App Store): apple.com was unreachable from the build box, so this value is from memory of Apple's published
 * fingerprint and has not been checked against the downloaded file. Check it once with
 * `curl -O https://www.apple.com/certificateauthority/AppleRootCA-G3.cer && openssl x509 -inform der -in AppleRootCA-G3.cer -noout -fingerprint -sha256`
 * before the first real purchase. A wrong value fails closed: every token is refused.
 */
export const APPLE_ROOT_CA_G3_SHA256 = "63:34:3A:BF:B8:9A:6A:03:EB:B5:7E:9B:3F:5F:A7:BE:7C:4F:5C:75:6F:30:17:B3:A8:C4:88:C3:65:3E:91:79";

/** DER of the OIDs Apple puts on its certificates: the receipt-signing leaf and the WWDR intermediate. */
const OID_LEAF = Buffer.from([0x06, 0x0a, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x63, 0x64, 0x06, 0x0b, 0x01]); // 1.2.840.113635.100.6.11.1
const OID_INTERMEDIATE = Buffer.from([0x06, 0x0a, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x63, 0x64, 0x06, 0x02, 0x01]); // 1.2.840.113635.100.6.2.1

export class AppleJwsError extends Error {}

export type VerifyOptions = {
  /** Fingerprints (colon hex) the chain may end at. Default: Apple Root CA G3. Tests pass their own. */
  roots?: string[];
  now?: Date;
  /** Marker OIDs are Apple-specific; tests with generated certs turn the check off only when they say so. */
  requireAppleOids?: boolean;
};

const b64u = (s: string) => Buffer.from(s, "base64url");

/** Verifies the JWS and returns its payload. Throws AppleJwsError on anything wrong. Never returns unverified data. */
export function verifyAppleJws<T = Record<string, unknown>>(jws: unknown, opts: VerifyOptions = {}): T {
  if (typeof jws !== "string" || jws.length > 60_000) throw new AppleJwsError("bad token");
  const parts = jws.split(".");
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) throw new AppleJwsError("bad token");
  let header: { alg?: unknown; x5c?: unknown };
  try {
    header = JSON.parse(b64u(parts[0]).toString("utf8"));
  } catch {
    throw new AppleJwsError("bad header");
  }
  if (header.alg !== "ES256") throw new AppleJwsError("bad algorithm");
  const x5c = header.x5c;
  if (!Array.isArray(x5c) || x5c.length !== 3 || x5c.some((c) => typeof c !== "string")) throw new AppleJwsError("bad chain");
  let leaf: X509Certificate, inter: X509Certificate, root: X509Certificate;
  try {
    [leaf, inter, root] = (x5c as string[]).map((c) => new X509Certificate(Buffer.from(c, "base64")));
  } catch {
    throw new AppleJwsError("bad certificate");
  }
  const now = opts.now ?? new Date();
  const pins = (opts.roots ?? [APPLE_ROOT_CA_G3_SHA256]).map((r) => r.toUpperCase());
  if (!pins.includes(root.fingerprint256.toUpperCase())) throw new AppleJwsError("untrusted root");
  for (const c of [leaf, inter, root]) {
    if (now < new Date(c.validFrom) || now > new Date(c.validTo)) throw new AppleJwsError("certificate not valid now");
  }
  if (!root.verify(root.publicKey)) throw new AppleJwsError("root not self-signed");
  if (!inter.verify(root.publicKey)) throw new AppleJwsError("intermediate not signed by root");
  if (!leaf.verify(inter.publicKey)) throw new AppleJwsError("leaf not signed by intermediate");
  if (opts.requireAppleOids !== false) {
    if (!leaf.raw.includes(OID_LEAF)) throw new AppleJwsError("not an Apple receipt-signing certificate");
    if (!inter.raw.includes(OID_INTERMEDIATE)) throw new AppleJwsError("not an Apple intermediate");
  }
  const ok = verify(
    "sha256",
    Buffer.from(`${parts[0]}.${parts[1]}`),
    { key: createPublicKey(leaf.publicKey.export({ type: "spki", format: "pem" })), dsaEncoding: "ieee-p1363" },
    b64u(parts[2]),
  );
  if (!ok) throw new AppleJwsError("bad signature");
  try {
    const payload = JSON.parse(b64u(parts[1]).toString("utf8"));
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error();
    return payload as T;
  } catch {
    throw new AppleJwsError("bad payload");
  }
}

/** JWSTransactionDecodedPayload, only the fields we use. */
export type AppleTransaction = {
  transactionId?: string;
  originalTransactionId?: string;
  bundleId?: string;
  productId?: string;
  type?: string;
  environment?: string;
  appAccountToken?: string;
  expiresDate?: number;
  revocationDate?: number;
  signedDate?: number;
};
export type AppleRenewalInfo = {
  autoRenewStatus?: number;
  gracePeriodExpiresDate?: number;
  originalTransactionId?: string;
  signedDate?: number;
  environment?: string;
};
export type AppleNotification = {
  notificationType?: string;
  subtype?: string;
  notificationUUID?: string;
  signedDate?: number;
  data?: { bundleId?: string; environment?: string; signedTransactionInfo?: string; signedRenewalInfo?: string; status?: number };
};

export type VerifiedTransaction = {
  originalTransactionId: string;
  productId: string;
  environment: "sandbox" | "production";
  appAccountToken: string | null;
  expiresAt: Date | null;
  revokedAt: Date | null;
  signedAt: Date;
};

const dateOf = (ms: unknown) => (typeof ms === "number" && Number.isFinite(ms) && ms > 0 ? new Date(ms) : null);
export const environmentOf = (e: unknown): "sandbox" | "production" => {
  if (e === "Production") return "production";
  if (e === "Sandbox") return "sandbox";
  throw new AppleJwsError("bad environment");
};

/** Verifies a signed transaction and checks it is ours (bundle, a subscription, an id). Returns only checked, typed fields. */
export function readSignedTransaction(jws: unknown, opts: VerifyOptions = {}): VerifiedTransaction {
  const t = verifyAppleJws<AppleTransaction>(jws, opts);
  if (t.bundleId !== APP_BUNDLE_ID) throw new AppleJwsError("wrong app");
  if (t.type !== undefined && t.type !== "Auto-Renewable Subscription") throw new AppleJwsError("not a subscription");
  const environment = environmentOf(t.environment);
  if (typeof t.originalTransactionId !== "string" || !/^\d{1,20}$/.test(t.originalTransactionId)) throw new AppleJwsError("bad transaction id");
  if (typeof t.productId !== "string" || !t.productId || t.productId.length > 200) throw new AppleJwsError("bad product");
  const token = typeof t.appAccountToken === "string" && /^[0-9a-f-]{36}$/i.test(t.appAccountToken) ? t.appAccountToken.toLowerCase() : null;
  return {
    originalTransactionId: t.originalTransactionId,
    productId: t.productId,
    environment,
    appAccountToken: token,
    expiresAt: dateOf(t.expiresDate),
    revokedAt: dateOf(t.revocationDate),
    signedAt: dateOf(t.signedDate) ?? new Date(),
  };
}

export type VerifiedNotification = {
  uuid: string;
  type: string;
  subtype: string | null;
  signedAt: Date;
  transaction: VerifiedTransaction | null;
  renewal: { autoRenew: boolean | null; graceUntil: Date | null } | null;
};

/** Verifies a V2 notification, and the transaction and renewal info inside it (each their own signed token). */
export function readNotification(signedPayload: unknown, opts: VerifyOptions = {}): VerifiedNotification {
  const n = verifyAppleJws<AppleNotification>(signedPayload, opts);
  if (typeof n.notificationUUID !== "string" || !/^[0-9a-f-]{36}$/i.test(n.notificationUUID)) throw new AppleJwsError("bad notification id");
  if (typeof n.notificationType !== "string" || n.notificationType.length > 60) throw new AppleJwsError("bad type");
  const data = n.data;
  if (data) {
    if (data.bundleId !== APP_BUNDLE_ID) throw new AppleJwsError("wrong app");
    environmentOf(data.environment);
  }
  const transaction = data?.signedTransactionInfo ? readSignedTransaction(data.signedTransactionInfo, opts) : null;
  let renewal: VerifiedNotification["renewal"] = null;
  if (data?.signedRenewalInfo) {
    const r = verifyAppleJws<AppleRenewalInfo>(data.signedRenewalInfo, opts);
    if (transaction && r.originalTransactionId && r.originalTransactionId !== transaction.originalTransactionId) throw new AppleJwsError("mismatched renewal");
    renewal = { autoRenew: r.autoRenewStatus === 1 ? true : r.autoRenewStatus === 0 ? false : null, graceUntil: dateOf(r.gracePeriodExpiresDate) };
  }
  return {
    uuid: n.notificationUUID.toLowerCase(),
    type: n.notificationType,
    subtype: typeof n.subtype === "string" ? n.subtype.slice(0, 60) : null,
    signedAt: dateOf(n.signedDate) ?? new Date(),
    transaction,
    renewal,
  };
}
