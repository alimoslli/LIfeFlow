import { getDb } from "../db/client";
import { enforceRateLimit, HttpError } from "../http";
import { appOpenFor } from "../services/waitlist";
import { isWidgetKeyFormat, resolveWidgetKey } from "../services/widget-keys";
import { getSessionUser, ipFromHeaders } from "./current-user";

/**
 * Who is calling a widget route: the widget's own key (`Authorization: Bearer lfw_...`), or the app's signed-in web view (session).
 * The key is accepted ONLY by the three routes that call this (GET /api/widget/day, POST /api/widget/tick, DELETE
 * /api/native/widget-key); `tests/unit/widget-key-scope.test.ts` fails when any other file resolves one. A key never starts a session
 * and never counts as opening the app (no `sessions` row is touched, so the idle rule is unchanged).
 *
 * A bearer that isn't shaped like a real key is refused before anything is counted; a failed lookup counts against the caller's
 * network (so fake keys can't fill the table), a real key only against its own limit.
 */
export type WidgetCaller = { userId: string; via: "key" | "session"; keyId: string | null; limitKey: string };

const NO_KEY = "Open Skylings to sign in again.";

export function bearerOf(req: Request): string | null {
  const h = req.headers.get("authorization");
  if (!h) return null;
  return h.match(/^Bearer\s+(\S+)$/i)?.[1] ?? "";
}

export async function widgetCaller(req: Request, opts: { allowKey?: boolean } = {}): Promise<WidgetCaller> {
  const raw = opts.allowKey === false ? null : bearerOf(req);
  if (raw !== null) {
    if (!isWidgetKeyFormat(raw)) throw new HttpError(401, NO_KEY);
    const owner = await resolveWidgetKey(getDb(), raw);
    if (!owner) {
      await enforceRateLimit(`widget-ip:${ipFromHeaders(req.headers)}`, 300, 3600);
      throw new HttpError(401, NO_KEY);
    }
    if (!(await appOpenFor(getDb(), owner.userId))) throw new HttpError(401, NO_KEY);
    return { userId: owner.userId, via: "key", keyId: owner.keyId, limitKey: `k:${owner.keyId}` };
  }
  const user = await getSessionUser();
  if (!user) throw new HttpError(401, "Not signed in");
  return { userId: user.id, via: "session", keyId: null, limitKey: `u:${user.id}` };
}
