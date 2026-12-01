# 0036: LifeFlow for Mac (desktop shell)

Status: accepted by the owner, 2026-12-01 (built on `claude/lifeflow-mac`, not merged).

## Decision
- Electron, in a top-level `desktop/` folder with its own `package.json`, so the web app's install and build do not change. Transparent, frameless, always-on-top windows; testable with Playwright `_electron` under xvfb.
- The windows load `/desktop/...` pages from the web app. They reuse the real components and services, so the desktop looks like the app and stays in sync. The shell holds no business logic.
- Sign in once with PKCE over a `lifeflow://` link. The site mints a code in `auth_challenges` (purpose `desktop-code`, hashed, 60 s, single use, bound to the user and to the PKCE challenge). The exchange returns a session marked `second_step_skipped`, so a desktop session can never open `/admin` or mint another code. A session that skipped the second step cannot mint one.
- The session lives in Electron's session store (cookie `bf_session` for the app address). Sign out deletes it at the server.
- Live moments come from one authenticated feed over existing records (to-do ticks, claimed stars, rewards). It never invents events.

## Why
Cheapest way to a real, professional desktop presence that matches the app and reuses its tested rules. A native Swift app would need every screen written twice.

## Consequences
Signing and notarization need Apple's developer membership (see `docs/desktop/SHIP.md`). Windows later reuses the same pages.
