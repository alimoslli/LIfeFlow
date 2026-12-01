# Headquarters on its own address

Owner's yes, 2026-12-01. Headquarters moves from `lifeflowweb.com/hq` to `hq.lifeflowweb.com`, with its own sign-in screen (Face ID). Built on branch `claude/hq-own-address`; not merged or deployed until you say so.

## What you will see

- `hq.lifeflowweb.com` opens only Headquarters. Signed out, you get the Headquarters sign-in screen with one button, "Sign in with Face ID". Every other page on that address is a plain 404, so the LifeFlow app and its login page are never there.
- `lifeflowweb.com/hq` (and anything under it) sends you on to `hq.lifeflowweb.com`. `/admin` stays where it is.
- No passkey on this phone yet? "Sign in on LifeFlow instead" opens LifeFlow's own sign-in (password plus the second step), then passes you to Headquarters once, within 60 seconds. It will not work from a session that skipped the second step (a remembered phone, or Google).
- Only you can finish the sign-in. Anyone else's passkey gets the same "couldn't be verified" answer as a wrong one, and no session.
- The sign-in on the HQ address is separate from the LifeFlow one (the cookie stays on each address only). Your passkey from `lifeflowweb.com` works on both.

## Your steps

1. In Vercel, open the LifeFlow project, Settings, Domains, and add `hq.lifeflowweb.com`.
2. Vercel shows one DNS line (a CNAME for `hq`). Add it where the domain's DNS is managed, and wait until Vercel shows the domain as valid.
3. In Vercel, Settings, Environment Variables, add `HQ_HOST` = `hq.lifeflowweb.com` for **Production** only (not Preview). Leave `APP_URL` and `WEBAUTHN_RP_ID` as they are (the passkey's site stays `lifeflowweb.com`).
4. Redeploy Production.
5. On your phone, open `hq.lifeflowweb.com` in Safari, sign in with Face ID, then Share, Add to Home Screen, and remove the old HQ icon (the one from `/hq`). The new one opens Headquarters straight away.

With `HQ_HOST` unset, everything works as before, `/hq` included.

## For the team

- Rules: `src/lib/hq-host.ts` (`hostRule`, used by `src/proxy.ts`). HQ sign-in: `src/app/hq-sign-in/`, `src/app/api/hq-auth/[step]/`. Handoff: `src/app/hq-handoff/` (main address) and `src/server/auth/hq-handoff.ts` (a single-use `auth_challenges` row, purpose `hq-handoff`, hashed, 60 seconds, bound to the owner; no migration, the purpose column is plain text).
- Passkey sign-in accepts exactly two origins: the `APP_URL` origin and `https://<HQ_HOST>` (`relyingParty().origins`).
- The agents' `/api/hq/*` calls keep working on both addresses.
- Not covered by an automated browser test: the e2e server has one host, so the host rules are covered by unit tests (`tests/unit/hq-host.test.ts`) and the handoff by `tests/integration/hq-handoff.test.ts`.
