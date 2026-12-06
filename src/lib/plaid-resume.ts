/**
 * The bank's OAuth sign-in can send the person to Safari and back into the app, which may have been closed meanwhile, so the Link token
 * is also kept on the device. It expires with the token itself (Plaid's last 30 minutes; we keep it 25), and goes on sign-out and after a link.
 */
export const PLAID_TOKEN_KEY = "lf-plaid-link-token";
export const PLAID_TOKEN_TTL_MS = 25 * 60_000;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export function saveResumeToken(token: string, store: Store, now = Date.now()) {
  store.setItem(PLAID_TOKEN_KEY, JSON.stringify({ t: token, exp: now + PLAID_TOKEN_TTL_MS }));
}

/** The token if it's still fresh; a stale or unreadable one is deleted and ignored. */
export function readResumeToken(store: Store, now = Date.now()): string | null {
  const raw = store.getItem(PLAID_TOKEN_KEY);
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as { t?: unknown; exp?: unknown };
    if (typeof v.t === "string" && typeof v.exp === "number" && v.exp > now) return v.t;
  } catch {}
  store.removeItem(PLAID_TOKEN_KEY);
  return null;
}

export function clearResumeToken(...stores: Store[]) {
  for (const s of stores) {
    try {
      s.removeItem(PLAID_TOKEN_KEY);
    } catch {}
  }
}
