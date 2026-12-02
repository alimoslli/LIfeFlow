/**
 * LifeFlow for Mac, as the website knows it (ADR 0036). The "On your Mac" door in Settings uses these two things.
 */

/**
 * Where the latest Mac app is downloaded from.
 * TODO(owner): there is no public address for the zip yet (the manual build's artifact is private, docs/desktop/SHIP.md). Set
 * MAC_APP_DOWNLOAD_URL (https only) when the zip has a home; until then this placeholder path answers "not found".
 */
export const MAC_APP_PLACEHOLDER = "/downloads/LifeFlow-for-Mac.zip";
export function macAppDownloadUrl(env: string | undefined = process.env.MAC_APP_DOWNLOAD_URL): string {
  const given = env?.trim();
  return given && /^https:\/\/[^\s]+$/.test(given) ? given : MAC_APP_PLACEHOLDER;
}

/**
 * A link the Mac app understands: lifeflow://show?skyling=1&box=0&top=1. The app reads only these three names with an exact
 * "1" or "0" (desktop/src/calm.cjs parseShowLink) and ignores everything else; a link never carries an address or a page.
 * The web page can't know the app's state (it runs in the browser), so each switch is two actions, never a lit toggle.
 */
export type ShowChoice = { skyling?: boolean; box?: boolean; top?: boolean };
export function macShowLink(choice: ShowChoice): string {
  const q = (["skyling", "box", "top"] as const).flatMap((k) => (choice[k] === undefined ? [] : [`${k}=${choice[k] ? 1 : 0}`]));
  return `lifeflow://show?${q.join("&")}`;
}
