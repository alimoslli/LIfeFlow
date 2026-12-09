import { createPrivateKey, createSign, randomUUID, X509Certificate } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** A made-up Apple-like chain (root, intermediate, leaf with Apple's marker OIDs), made once with openssl, for the JWS tests. */
const sh = (args: string[], cwd: string) => execFileSync("openssl", args, { cwd, stdio: "pipe" });

export type Chain = { x5c: string[]; leafKeyPem: string; rootFingerprint: string };

export function makeChain(opts: { days?: number; leafOid?: boolean; rsaLeaf?: boolean; hiddenOid?: boolean; interIsCa?: boolean } = {}): Chain {
  const d = mkdtempSync(path.join(tmpdir(), "apple-"));
  const days = String(opts.days ?? 3650);
  writeFileSync(
    path.join(d, "ext.cnf"),
    [
      "[root]",
      "basicConstraints=critical,CA:TRUE",
      "[inter]",
      ...(opts.interIsCa === false ? [] : ["basicConstraints=critical,CA:TRUE"]),
      "1.2.840.113635.100.6.2.1=ASN1:NULL",
      "[leaf]",
      // hiddenOid: Apple's marker bytes sit inside another extension's value, which is not the marker extension
      ...(opts.hiddenOid ? ["1.2.3.4=DER:060a2a864886f76364060b01"] : opts.leafOid === false ? [] : ["1.2.840.113635.100.6.11.1=ASN1:NULL"]),
    ].join("\n"),
  );
  sh(["ecparam", "-name", "secp384r1", "-genkey", "-noout", "-out", "root.key"], d);
  sh(
    [
      "req",
      "-new",
      "-x509",
      "-key",
      "root.key",
      "-sha384",
      "-days",
      days,
      "-subj",
      "/CN=Test Root",
      "-addext",
      "basicConstraints=critical,CA:TRUE",
      "-out",
      "root.pem",
    ],
    d,
  );
  sh(["ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", "inter.key"], d);
  sh(["req", "-new", "-key", "inter.key", "-subj", "/CN=Test Intermediate", "-out", "inter.csr"], d);
  sh(
    [
      "x509",
      "-req",
      "-in",
      "inter.csr",
      "-CA",
      "root.pem",
      "-CAkey",
      "root.key",
      "-CAcreateserial",
      "-sha384",
      "-days",
      days,
      "-extfile",
      "ext.cnf",
      "-extensions",
      "inter",
      "-out",
      "inter.pem",
    ],
    d,
  );
  if (opts.rsaLeaf) sh(["genpkey", "-algorithm", "RSA", "-pkeyopt", "rsa_keygen_bits:2048", "-out", "leaf.key"], d);
  else sh(["ecparam", "-name", "prime256v1", "-genkey", "-noout", "-out", "leaf.key"], d);
  sh(["req", "-new", "-key", "leaf.key", "-subj", "/CN=Test Leaf", "-out", "leaf.csr"], d);
  sh(
    [
      "x509",
      "-req",
      "-in",
      "leaf.csr",
      "-CA",
      "inter.pem",
      "-CAkey",
      "inter.key",
      "-CAcreateserial",
      "-sha256",
      "-days",
      days,
      "-extfile",
      "ext.cnf",
      "-extensions",
      "leaf",
      "-out",
      "leaf.pem",
    ],
    d,
  );
  const der = (f: string) => new X509Certificate(readFileSync(path.join(d, f))).raw.toString("base64");
  const root = new X509Certificate(readFileSync(path.join(d, "root.pem")));
  return {
    x5c: [der("leaf.pem"), der("inter.pem"), der("root.pem")],
    leafKeyPem: readFileSync(path.join(d, "leaf.key"), "utf8"),
    rootFingerprint: root.fingerprint256,
  };
}

const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

/** Signs a payload like Apple does (ES256, x5c header). */
export function sign(chain: Chain, payload: unknown, header: Record<string, unknown> = {}) {
  const h = enc({ alg: "ES256", x5c: chain.x5c, ...header });
  const body = `${h}.${enc(payload)}`;
  const rsa = chain.leafKeyPem.includes("BEGIN PRIVATE KEY") && createPrivateKey(chain.leafKeyPem).asymmetricKeyType === "rsa";
  const sig = createSign("sha256")
    .update(body)
    .sign(rsa ? { key: chain.leafKeyPem } : { key: chain.leafKeyPem, dsaEncoding: "ieee-p1363" });
  return `${body}.${sig.toString("base64url")}`;
}

let counter = 1_000_000;
export const newOtid = () => String(++counter) + String(Math.floor(Math.random() * 1e6));

export function txPayload(o: {
  otid: string;
  token?: string | null;
  bundleId?: string;
  expires?: number;
  env?: string;
  product?: string;
  revoked?: number;
  signedDate?: number;
}) {
  return {
    transactionId: o.otid,
    originalTransactionId: o.otid,
    bundleId: o.bundleId ?? "com.skylingsapp.app",
    productId: o.product ?? "skylings.pro.monthly",
    type: "Auto-Renewable Subscription",
    environment: o.env ?? "Sandbox",
    ...(o.token === null ? {} : { appAccountToken: o.token }),
    expiresDate: o.expires ?? Date.now() + 30 * 86_400_000,
    ...(o.revoked ? { revocationDate: o.revoked } : {}),
    signedDate: o.signedDate ?? Date.now(),
  };
}

export function notification(chain: Chain, type: string, tx: unknown, o: { subtype?: string; uuid?: string; signedDate?: number; renewal?: unknown } = {}) {
  return sign(chain, {
    notificationType: type,
    ...(o.subtype ? { subtype: o.subtype } : {}),
    notificationUUID: o.uuid ?? randomUUID(),
    signedDate: o.signedDate ?? Date.now(),
    data: {
      bundleId: "com.skylingsapp.app",
      environment: "Sandbox",
      signedTransactionInfo: sign(chain, tx),
      ...(o.renewal ? { signedRenewalInfo: sign(chain, o.renewal) } : {}),
    },
  });
}
