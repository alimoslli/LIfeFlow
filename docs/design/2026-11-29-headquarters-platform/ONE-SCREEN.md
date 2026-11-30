# HQ is one screen (owner, 2026-11-29)

The owner's words: "We're trying to build a platform, a unified platform where I can control, manage, and oversee all of LifeFlow's operations. I don't want to get lost in different pages. Only put different tabs when it's necessary." And: "fully for convenience and just for it to look like it's a part of LifeFlow." No decoration (no flowers, no buildings), no pixel people.

## The screen (/hq), top to bottom
1. **Needs you**: the one open decision card inline ("Go for it", "Not yet", "Change something"), or a calm all-clear. "Hear the catch-up" plays the COO's latest summary on tap only.
2. **The office**: everyone at their desk, real pictures from `v12-desks/<role>-working.webp` and `<role>-off.webp` (cut-out, transparent; `you` is the owner, then coo, cfo, design, cto, quality, ai, cmo, feedback, research). The owner's desk at the head, the COO's next to it, the 8 heads below in two columns. Under each desk: the title, and either the live line of what they're doing now (from the HQ live line or their last check-in; never made up; types itself in) or "Back at 8 AM"/"Off". Their team as small dots under the desk, lit if working. Working is shown by the working picture plus a soft warm glow; off by the off picture, dimmed.
3. **The meeting room** below it, the same chat as now (Text/Voice switch, voice-note bubbles, nothing auto-plays), with the Talk bar docked at the bottom. A **To:** row of small faces above the text box picks who hears the message ("Everyone" or any heads); replying to a message pre-picks its sender. The message is delivered only to the picked heads' inboxes (the COO always gets a copy for the record). His bubble shows the small faces and "Sent to 2".

Tapping a desk opens that person as a sheet over the screen (not a new page): the big working/off picture, title and name, what they're doing now with the last 3 steps, their team with who's working, the private chat with them right there in the sheet, Talk and Message, Pause/Resume, and their slips line (rulebook). Close returns to the same scroll position.

The work list (missions in progress, waiting on him, done today) is a sheet too, opened from a small "What's moving" row under Needs you. Settings is a gear in the corner. No dock. The old Team, Work, Room and More tabs go away; their URLs redirect to /hq.

## Motion (ADR 0007 rules: transform/opacity, prefers-reduced-motion stills it, nothing depends on it)
- A working desk breathes a soft warm glow; its screen light flickers gently.
- The live line types itself in when it changes.
- Voice-note waveform moves while it's being read aloud.
- Tapping a desk zooms into the sheet; closing zooms back.
- A finished task plays a small cheer (celebrate("small")) on that desk.

## Polish from the build screenshots (build-shots/)
- The room must never open with its first message cut off or with the header's sun over text.
- The last message must never sit under the Talk bar.
- No big empty gap on Home; "Change something" stays on one line.

## Two pages (owner, 2026-11-30)
After testing one screen the owner asked for the team on its own page: "i want the team to be on a different tab i swipe right to see, then from there i see all their controls ... and the first page is managing my business". So:
- **Home** (`/hq`): Needs you, What's moving, the meeting room, Talk docked.
- **Team** (`/hq/team`): the office (every desk). A desk opens that person's sheet there (`/hq/team?desk=`), and Close returns to Team.
- The two names sit on a horizon line under the header with a sun under the current one; a sideways swipe moves between them (never from the To: row, Talk, a text box or an open sheet). Home's name carries the count of what needs him while he is on Team.
- The room no longer shows bare "X checked in." lines; a check-in appears only when it is a line a person would say.
