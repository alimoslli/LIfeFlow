/**
 * LifeFlow for Mac, as the website knows it (ADR 0036). The "On your Mac" door in Settings uses these two things.
 */

/**
 * Where the latest Mac app is downloaded from.
 * TODO(owner): there is no public address for the zip yet (the manual build's artifact is private, docs/desktop/SHIP.md). Set
 * MAC_APP_DOWNLOAD_URL (https only) when the zip has a home; until then this placeholder path answers "not found".
 */
export const MAC_APP_PLACEHOLDER = "/downloads/LifeFlow-for-Mac.zip";
export function macAppDownloadUrl(
  env: string | undefined = process.env.MAC_APP_DOWNLOAD_URL,
  latestJson: string | undefined = process.env.MAC_APP_LATEST_JSON,
): string {
  const given = env?.trim();
  if (given && /^https:\/\/[^\s]+$/.test(given)) return given;
  // no separate address set: the zip the version file points at is the download too (one setting to publish a version)
  return macAppLatest(latestJson)?.url ?? MAC_APP_PLACEHOLDER;
}

/** Vercel Blob's public stores: the one outside host the Mac app will update from (desktop/src/updater.cjs says the same). */
const BLOB_HOST = /^[a-z0-9-]+\.public\.blob\.vercel-storage\.com$/;
export type MacLatest = { version: string; url: string; sha256: string; size: number };

/**
 * The Mac app's version file (what /api/desktop/latest serves): `MAC_APP_LATEST_JSON` holds {version, url, sha256, size}, written by
 * `npm run release` in desktop/. Anything off (not https, a host other than a Blob store or this site, a bad hash) is "no update", never passed on.
 */
export function macAppLatest(raw: string | undefined = process.env.MAC_APP_LATEST_JSON, appUrl: string | undefined = process.env.APP_URL): MacLatest | null {
  if (!raw?.trim()) return null;
  try {
    const j = JSON.parse(raw) as Partial<MacLatest>;
    const { version, url, sha256, size } = j;
    if (typeof version !== "string" || !/^\d+(\.\d+){0,2}$/.test(version)) return null;
    if (typeof url !== "string" || typeof sha256 !== "string" || !/^[0-9a-f]{64}$/i.test(sha256)) return null;
    if (typeof size !== "number" || !Number.isInteger(size) || size <= 0) return null;
    const u = new URL(url);
    const own = appUrl ? new URL(appUrl).host : null;
    if (u.protocol !== "https:" || u.username || u.password || u.port) return null;
    if (!BLOB_HOST.test(u.hostname) && u.host !== own) return null;
    return { version, url, sha256: sha256.toLowerCase(), size };
  } catch {
    return null;
  }
}

/**
 * A link the Mac app understands: lifeflow://show?skyling=1&box=0&top=1. The app reads only these three names with an exact
 * "1" or "0" (desktop/src/calm.cjs parseShowLink) and ignores everything else; a link never carries an address or a page.
 * The web page can't know the app's state (it runs in the browser), so each switch is two actions, never a lit toggle.
 */
export type ShowChoice = { skyling?: boolean; box?: boolean; top?: boolean; look?: boolean };
export function macShowLink(choice: ShowChoice): string {
  const q = (["skyling", "box", "top", "look"] as const).flatMap((k) => (choice[k] === undefined ? [] : [`${k}=${choice[k] ? 1 : 0}`]));
  return `lifeflow://show?${q.join("&")}`;
}
