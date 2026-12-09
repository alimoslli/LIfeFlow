import { verify, X509Certificate } from "node:crypto";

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

/** Apple's marker extensions: the receipt-signing leaf and the WWDR intermediate. They must be real extensions, not bytes anywhere in the cert. */
const OID_LEAF = "1.2.840.113635.100.6.11.1";
const OID_INTERMEDIATE = "1.2.840.113635.100.6.2.1";
const OID_BASIC_CONSTRAINTS = "2.5.29.19";

type Der = { tag: number; start: number; end: number };
function readDer(buf: Buffer, at: number): Der {
  if (at + 2 > buf.length) throw new AppleJwsError("bad certificate");
  const tag = buf[at];
  let len = buf[at + 1];
  let off = at + 2;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n < 1 || n > 4 || off + n > buf.length) throw new AppleJwsError("bad certificate");
    len = 0;
    for (let i = 0; i < n; i++) len = len * 256 + buf[off + i];
    off += n;
  }
  if (off + len > buf.length) throw new AppleJwsError("bad certificate");
  return { tag, start: off, end: off + len };
}
const children = (buf: Buffer, d: Der) => {
  const out: Der[] = [];
  for (let at = d.start; at < d.end;) {
    const c = readDer(buf, at);
    out.push(c);
    at = c.end;
  }
  return out;
};
function oidString(buf: Buffer, d: Der): string {
  const b = buf.subarray(d.start, d.end);
  const parts: number[] = [Math.floor(b[0] / 40), b[0] % 40];
  let v = 0;
  for (let i = 1; i < b.length; i++) {
    v = v * 128 + (b[i] & 0x7f);
    if (!(b[i] & 0x80)) {
      parts.push(v);
      v = 0;
    }
  }
  return parts.join(".");
}

/** The certificate's real X.509 extensions: oid -> the extension's value bytes. Throws on anything malformed. */
export function certExtensions(cert: X509Certificate): Map<string, Buffer> {
  const raw = cert.raw;
  const top = readDer(raw, 0);
  const tbs = children(raw, top)[0];
  const out = new Map<string, Buffer>();
  for (const f of children(raw, tbs)) {
    if (f.tag !== 0xa3) continue; // [3] EXPLICIT extensions
    const list = children(raw, readDer(raw, f.start));
    for (const ext of list) {
      const parts = children(raw, ext);
      const oid = oidString(raw, parts[0]);
      const value = parts[parts.length - 1];
      if (value.tag !== 0x04 || out.has(oid)) throw new AppleJwsError("bad extension");
      out.set(oid, raw.subarray(value.start, value.end));
    }
  }
  return out;
}

function isCa(cert: X509Certificate): boolean {
  const v = certExtensions(cert).get(OID_BASIC_CONSTRAINTS);
  if (!v) return false;
  const seq = readDer(v, 0);
  const first = children(v, seq)[0];
  return !!first && first.tag === 0x01 && v[first.start] !== 0;
}

export class AppleJwsError extends Error {}

export type VerifyOptions = {
  /** Fingerprints (colon hex) the chain may end at. Default: Apple Root CA G3. Tests pass their own. */
  roots?: string[];
  now?: Date;
};

const b64u = (s: string) => Buffer.from(s, "base64url");

/** Verifies the JWS and returns its payload. Throws AppleJwsError on anything wrong. Never returns unverified data. */
export function verifyAppleJws<T = Record<string, unknown>>(jws: unknown, opts: VerifyOptions = {}): T {
  return refusing(verifyInner<T>)(jws, opts);
}

function verifyInner<T>(jws: unknown, opts: VerifyOptions): T {
  if (typeof jws !== "string" || jws.length > 60_000) throw new AppleJwsError("bad token");
  const parts = jws.split(".");
  if (parts.length !== 3 || parts.some((p) => !/^[A-Za-z0-9_-]+$/.test(p))) throw new AppleJwsError("bad token");
  let header: { alg?: unknown; x5c?: unknown };
  try {
    header = JSON.parse(b64u(parts[0]).toString("utf8"));
  } catch {
    throw new AppleJwsError("bad header");
  }
  if (!header || typeof header !== "object" || Array.isArray(header)) throw new AppleJwsError("bad header");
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
  try {
    if (!isCa(inter) || !isCa(root)) throw new AppleJwsError("not a certificate authority");
    if (!certExtensions(leaf).has(OID_LEAF)) throw new AppleJwsError("not an Apple receipt-signing certificate");
    if (!certExtensions(inter).has(OID_INTERMEDIATE)) throw new AppleJwsError("not an Apple intermediate");
  } catch (e) {
    throw e instanceof AppleJwsError ? e : new AppleJwsError("bad certificate");
  }
  if (leaf.publicKey.asymmetricKeyType !== "ec" || leaf.publicKey.asymmetricKeyDetails?.namedCurve !== "prime256v1")
    throw new AppleJwsError("leaf key must be P-256");
  const sig = b64u(parts[2]);
  if (sig.length !== 64) throw new AppleJwsError("bad signature");
  const ok = verify("sha256", Buffer.from(`${parts[0]}.${parts[1]}`), { key: leaf.publicKey, dsaEncoding: "ieee-p1363" }, sig);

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
function readSignedTransactionInner(jws: unknown, opts: VerifyOptions = {}): VerifiedTransaction {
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
function readNotificationInner(signedPayload: unknown, opts: VerifyOptions = {}): VerifiedNotification {
  const n = verifyAppleJws<AppleNotification>(signedPayload, opts);
  if (typeof n.notificationUUID !== "string" || !/^[0-9a-f-]{36}$/i.test(n.notificationUUID)) throw new AppleJwsError("bad notification id");
  if (typeof n.notificationType !== "string" || n.notificationType.length > 60) throw new AppleJwsError("bad type");
  const data = n.data;
  if (data) {
    if (data.bundleId !== APP_BUNDLE_ID) throw new AppleJwsError("wrong app");
    environmentOf(data.environment);
  }
  const transaction = data?.signedTransactionInfo ? readSignedTransactionInner(data.signedTransactionInfo, opts) : null;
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

/** Any malformed input is the verifier's own refusal, never a crash: a TypeError from an odd shape becomes an AppleJwsError (a 400, not a 500). */
const refusing =
  <A extends unknown[], R>(f: (...a: A) => R) =>
  (...a: A): R => {
    try {
      return f(...a);
    } catch (e) {
      throw e instanceof AppleJwsError ? e : new AppleJwsError("malformed");
    }
  };
export const readSignedTransaction = refusing(readSignedTransactionInner);
export const readNotification = refusing(readNotificationInner);
