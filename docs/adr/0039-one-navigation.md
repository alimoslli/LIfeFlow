# ADR 0039: One way to move through the app

Date: 2026-12-06. Status: built on `look/one-navigation`, with the QA review before it merges.

## Context
The live app mixed ways to move: pill rows (Today's planning pages, the skyling's page, School, laptop Money), a separate top bar
on the skyling's page, a phone bar and a laptop bar that differed, and a dock whose life place depended only on the saved
"what fills your week" answer. The owner approved the pictures on 2026-12-06 ("I love all, and merge"), with one change: the add
control is not in the dock (its place is being redesigned), and the dock never has six things.

## Decision
- **The dock** is Today, the skyling, Money, one life place, More. The life place is decided on the server from real records first
  (`lifeSlotFor`: a course or a class event means School; an employer or a shift means Work), the saved life stage only when there
  are none, and nothing for a person with neither. With both, School; the one not in the dock is a door in More. A laptop's rail
  follows the same rule.
- **Sections** of a place are horizon tabs (`.lf-horizon`) in one component (`shell/place-tabs.tsx`), directly under the top bar.
  Pills are retired everywhere. Long rows scroll and fade at the edge (`data-fade-*`).
- **One top bar** (`AppBar`): back only when deeper than a dock place or its tabs, the page name, search, settings; the same
  bar on the skyling's page (drawn inside its pinned column so the chat's keyboard behaviour is unchanged). The demo account's
  "Sample data" mark leaves it.
- A detail, a setting or adding is a sheet (the shared `Sheet`); pages are not converted in this change.

## Not done here
- The add control (Capture stays a quiet word on the skyling's page until the redesign).
- "Your week" as a skyling tab: no such page exists yet, so Chat, Updates and Profile only.
- Laptops keep the ask field in the bar (not on Today).

## Rules that stay
Chat page never prefetched; New chat doesn't navigate; every chat-session rule in CLAUDE.md is unchanged.
