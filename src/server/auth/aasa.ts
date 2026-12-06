import { IOS_BUNDLE_ID, IOS_PLAID_REDIRECT_PATH, IOS_RETURN_PATH } from "@/lib/ios-app";

/**
 * apple-app-site-association: which app may open this site's links (applinks) and use its passkeys (webcredentials).
 * Needs the owner's Apple Team ID (APPLE_TEAM_ID); without it there is no file (404), so nothing half-true is served.
 */
export function aasa(env: Record<string, string | undefined> = process.env) {
  const team = env.APPLE_TEAM_ID?.trim();
  if (!team || !/^[A-Z0-9]{10}$/.test(team)) return null;
  const appID = `${team}.${IOS_BUNDLE_ID}`;
  return {
    applinks: {
      details: [
        {
          appIDs: [appID],
          // only what must open the app: the bank's return and the sign-in hand-off; every other link stays in the browser
          components: [{ "/": `${IOS_PLAID_REDIRECT_PATH}*`, comment: "Plaid bank sign-in returns to the app" }, { "/": `${IOS_RETURN_PATH}*` }],
        },
      ],
    },
    webcredentials: { apps: [appID] },
  };
}
