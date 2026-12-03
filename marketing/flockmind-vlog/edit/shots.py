"""The cut list (see "Flockmind - vlog shotlist.md"). Times in seconds; cameras in source px (2940x1912):
cam keys (t, cx, cy, h) where h is the crop height (width = h * 9/16). map: [(t_out, t_src)] (speed ramps)."""
CAPTION_FONT = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"
# The end line under the wordmark is its own layer. The delivered cuts bake in the film kit's download line with
# FLOCKMIND_END_LINE="Get Flockmind on GitHub."; without the variable the ending is neutral (the name only). Any line can
# also be laid over the last seconds in an editor from the ready-made transparent "end line" PNGs.
import os  # noqa: E402
END_LINE = os.environ.get("FLOCKMIND_END_LINE", "")
DOWNLOAD_LINE = "Get Flockmind on GitHub."  # the film kit's download line (Act 1, shot A1)
END_LINE_OPTIONS = (DOWNLOAD_LINE,)  # the only end line: Flockmind is a free download on GitHub


# A half-beat (0.25 s) is 7.5 frames, so 1.25 s shots alternate 38 and 37 frames (F37) to keep every later cut on the grid.
F37 = 37 / 30
F53 = 53 / 30  # likewise 1.75 s (52.5 frames)
F52 = 52 / 30


def lin(dur, s0, s1):
    return [(0, s0), (dur, s1)]


SHOTS = [
    # ---- Part 1: the vlog. Captions = the voiceover, lowercase; at most ~5 words a chunk, each on screen >= 1.2 s; one key
    # word per line in the app's golden-egg gold (*word*). They sit at y 1430 (above the bottom 20%) unless a shot says.
    dict(id="s01_hook", src="needs", dur=3.5, map=lin(3.5, 0.0, 3.5),  # a calm second on the flock, then the cardinal comes out (needs T 1.0)
         cam=[(0, 2650, 700, 1250), (1.0, 2630, 700, 1200), (1.6, 1560, 790, 1250), (3.5, 1480, 790, 1000)],
         caps=[(1.0, 2.3, "when my AI *needs* me,"), (2.3, 3.6, "it comes and gets me")]),
    dict(id="s02_day", src="morning", dur=2.5, map=lin(2.5, 0.0, 2.5),
         cam=[(0, 2050, 956, 1912), (2.5, 2400, 820, 1640)], caps=[(0.1, 1.3, "let me show you"), (1.3, 2.6, "how i code now")]),
    # the count (morning clip times = its own T + 0.7): one fixed frame on the perch, each beat starts as a new chat's bird
    # appears (0.15 s in); birds are only ever added
    dict(id="s03a_start", src="morning", dur=1.25, map=lin(1.25, 2.55, 3.80), cam=[(0, 2640, 625, 1100), (1.25, 2640, 625, 1090)], caps=[(0.05, 1.35, "one agent…")]),
    dict(id="s03b_start", src="morning", dur=F37, map=lin(F37, 4.00, 4.00 + F37), cam=[(0, 2640, 625, 1090), (F37, 2640, 625, 1080)], caps=[(0.05, 1.35, "two…")]),
    dict(id="s03c_start", src="morning", dur=1.25, map=lin(1.25, 5.45, 6.70), cam=[(0, 2640, 625, 1080), (1.25, 2640, 625, 1070)], caps=[(0.05, 1.35, "three…")]),
    dict(id="s03d_start", src="morning", dur=1.5, map=lin(1.5, 6.90, 8.40), cam=[(0, 2640, 625, 1070), (1.5, 2635, 628, 1060)], caps=[(0.1, 1.5, "four, all at once")]),
    dict(id="s04_more", src="morning", dur=2.0, map=[(0, 8.45), (0.6, 9.45), (2.0, 11.45)],
         cam=[(0, 2560, 640, 1300), (2.0, 2460, 640, 1560)], caps=[(0.1, 2.0, "honestly? let's do *six*")]),
    # the helpers beat: the Sync fix duck's helper chick pops out (morning clip 11.8 = its T 11.1); he points at it, then at the parrot next to it
    dict(id="s05_helpers", src="morning", dur=5.0, map=lin(5.0, 11.55, 16.55),
         cam=[(0, 2450, 640, 860), (0.4, 2430, 640, 800), (5.0, 2440, 640, 770)],
         caps=[(0.2, 1.4, "they even bring *helpers*"), (1.4, 2.6, "point at one,"), (2.6, 3.8, "it tells you *exactly*"), (3.8, 5.0, "what it's doing")]),
    dict(id="s06_coffee", src="morning", dur=F37, map=[(0, 16.55), (F37, 24.3)],
         cam=[(0, 2300, 956, 1912), (F37, 2250, 956, 1912)], caps=[(0.03, F37, "so i grab a coffee")]),
    dict(id="s07_needs", src="needs", dur=1.0, map=lin(1.0, 0.75, 1.75),
         cam=[(0, 2560, 760, 1300), (0.25, 2500, 770, 1300), (1.0, 1650, 800, 1200)], caps=[(0.2, 1.3, "until *codex* needs me")]),
    dict(id="s07b_sign", src="needs", dur=1.0, map=lin(1.0, 1.75, 2.75),
         stack=([(0, 1470, 760, 640), (1.0, 1470, 760, 610)], [(0, 2523, 800, 650), (1.0, 2523, 800, 640)]),
         caps=[(-1.0, 1.0, "until *codex* needs me")], cap_y=880),  # carried over the cut (no second pop)
    dict(id="s08_two", src="needs", dur=F53, map=lin(F53, 3.3, 3.3 + F53),  # 53 frames; s16 (82) evens it out
         cam=[(0, 1700, 830, 1350), (F53, 1625, 822, 1300)], caps=[(0.35, F53, "then *claude*")]),
    dict(id="s09_tap", src="needs", dur=2.5, map=[(0, 5.3), (2.5, 7.95)],
         cam=[(0, 1590, 760, 1250), (2.5, 1535, 690, 1200)], caps=[(0.6, 2.5, "*one tap* takes me there")]),
    dict(id="s10a_slide", src="codexclip", dur=1.0, map=lin(1.0, 0.0, 1.0),
         cam=[(0, 1900, 900, 1912), (1.0, 2000, 900, 1912)]),
    dict(id="s10b_approve", src="codexclip", dur=3.0, map=[(0, 1.0), (3.0, 4.5)],
         stack=([(0, 1640, 600, 1180), (3.0, 1628, 600, 1140)], [(0, 2500, 1290, 780), (3.0, 2522, 1302, 735)]), cap_y=860,
         caps=[(0.1, 1.45, "i answer it myself,"), (1.45, 3.0, "and it's back to work")]),
    dict(id="s11_eggs", src="eggs", dur=3.5, map=[(0, 0.3), (3.5, 5.3)],
         cam=[(0, 2560, 660, 1250), (3.5, 2610, 690, 1150)], caps=[(0.4, 1.75, "every finished task,"), (1.75, 3.5, "an *egg* in the nest")]),
    dict(id="s12_list", src="rec3", dur=3.0, map=lin(3.0, 4.0, 7.0), clean="rec3",
         cam=[(0, 2520, 860, 1500), (3.0, 2535, 850, 1440)], cap_y=330, caps=[(0.4, 1.6, "tap the nest:"), (1.6, 3.0, "everything they finished today")]),
    dict(id="s13_toss", src="rec3", dur=2.5, map=lin(2.5, 0.95, 3.45), clean="rec3",
         cam=[(0, 2480, 760, 1500), (2.5, 2455, 735, 1500)], caps=[(0.1, 1.3, "and a little *game*"), (1.3, 2.5, "while i wait")]),
    # ---- Part 2: the reveal
    dict(id="s14_murm", src="rec1", dur=2.5, map=lin(2.5, 230.5, 233.25), clean="mur",
         cam=[(0, 2360, 1000, 1912), (2.5, 2335, 1000, 1912)], caps=[(0.3, 2.5, "ok so what is this?")]),
    dict(id="s15a_name", src="rec2", dur=2.0, map=lin(2.0, 0.4, 2.4),
         cam=[(0, 1330, 690, 1420), (2.0, 1322, 682, 1355)], caps=[(0.2, 2.0, "it's called *Flockmind*")]),
    dict(id="s15b_homes", src="rec2", dur=2.5, map=[(0, 4.4), (2.5, 16.4)],
         stack=([(0, 1470, 1290, 1000), (2.5, 1470, 1290, 1000)], [(0, 2700, 700, 560), (2.5, 2700, 700, 560)]),
         caps=[(0.1, 1.3, "every chat gets a bird."), (1.3, 2.5, "you pick their home")], cap_y=850),
    dict(id="s16_made", src="rec2", dur=2.75, map=lin(2.75, 49.2, 51.95), clean="party2",
         cam=[(0, 1525, 762, 1310), (2.75, 1470, 740, 1150)], caps=[(0.2, 1.5, "i *built* it"), (1.5, 2.75, "and yes,")], cap_y=440),  # over the dark top, not the card text
    dict(id="s17_party", src="rec2", dur=8.0, map=lin(8.0, 52.0, 62.0), clean="party2",  # the party, 1.25x
         # every key stays between the menu bar (y < 64) and the Dock (y > 1757): the party dims and lights the whole
         # screen, so those two bands can't be swapped for the neutral ones until it ends (clean.PartyCleaner)
         cam=[(0, 1470, 790, 1450), (1.2, 1470, 905, 1680), (2.8, 1470, 910, 1690), (4.4, 1470, 1182, 1150), (6.0, 1470, 1007, 1500), (7.6, 1470, 910, 1690), (8.0, 1470, 910, 1690)],  # held: bookend.py eases the ending out from exactly this
         caps=[(0.0, 1.3, "it throws a *party*"), (6.1, 8.0, "and it's *free* on GitHub")], cap_y=560),
    # the end card, used only while the Blender ending isn't there (assemble.py drops it when out/bookend_end.mp4 exists)
    dict(id="s18_end", src="rec2", dur=3.5, map=lin(3.5, 61.6, 65.1), clean="party2", fallback_end=True, title=True,
         cam=[(0, 1470, 910, 1690), (3.5, 1470, 910, 1690)]),
]

# ---- The opening (a separate, swappable segment that runs BEFORE the vlog; assemble.py adds it with FLOCKMIND_OPENING=1).
# Act 1 of the film kit on the recreated Mac (opening/scene.html, src "opening"): the Flockmind website (the site itself,
# opening/site.mjs) and its "Download for Mac", the drag to Applications, the Mac's "Not Opened" warning, Privacy &
# Security > Open Anyway, then the app's three welcome steps. Captions follow the site's own setup steps, in chunks of at
# least 1.2 s. Every cut lands on a half-beat (0.25 s) after the dive (2.5 s), so on the music's grid; 1.25 s shots
# alternate 38 and 37 frames, and a few are played a touch faster or slower than the scene to fit.
OPENING = [
    # the website, as the dive lands on it: a slow push-in on "Download for Mac" with the "Not on Windows yet." line in
    # view, the pointer presses it (scene t 1.15)
    dict(id="op1a_site", src="opening", dur=1.5, map=lin(1.5, 0.0, 1.5),
         cam=[(0, 1470, 956, 1912), (0.2, 1470, 956, 1912), (1.5, 1325, 1000, 1350)], caps=[(0.1, 1.5, "Download Flockmind for Mac.")], cap_y=1740),
    # Safari's download ring fills in the toolbar (Flockmind.zip), then the camera pulls back over the site's Observatory
    dict(id="op1b_ring", src="opening", dur=1.0, map=lin(1.0, 1.5, 2.36),  # ends inside the Safari beat (Finder from 2.4)
         cam=[(0, 2687, 514, 900), (0.35, 2687, 514, 900), (1.0, 2460, 918, 1707)]),
    dict(id="op2_drag", src="opening", dur=2.25, map=lin(2.25, 2.4, 4.6),
         cam=[(0, 1470, 956, 1912), (2.25, 1460, 900, 1800)], caps=[(0.05, 2.25, "Drag it into Applications.")], cap_y=1740),
    dict(id="op3_warning", src="opening", dur=F37, map=lin(F37, 4.6, 5.9),  # 37 frames: with op2's 68, 3.5 s on the grid
         cam=[(0, 1470, 956, 1912), (F37, 1470, 900, 1780)], caps=[(0.0, F37, "Click Done.")], cap_y=1700),
    dict(id="op4_open", src="opening", dur=2.5, map=lin(2.5, 5.9, 8.0),
         cam=[(0, 1610, 956, 1912), (2.5, 1610, 956, 1912)], caps=[(0.0, 1.25, "Privacy & Security, Open Anyway."), (1.25, 2.5, "Your Mac only asks once.")], cap_y=1700),
    dict(id="op5a_home", src="opening", dur=1.25, map=lin(1.25, 8.0, 9.0), cam=[(0, 1470, 956, 1912), (1.25, 1470, 956, 1912)], caps=[(0.0, 1.25, "Pick a home for your birds.")], cap_y=1745),
    dict(id="op5b_connect", src="opening", dur=F37, map=lin(F37, 9.0, 9.95), cam=[(0, 1470, 956, 1912), (F37, 1470, 956, 1912)], caps=[(0.0, F37, "Connect your AI in one line.")], cap_y=1745),
    dict(id="op5c_allow", src="opening", dur=1.25, map=lin(1.25, 9.95, 10.85), cam=[(0, 1470, 956, 1912), (1.25, 1470, 956, 1912)], caps=[(0.0, 1.25, "Let its bird sit with you.")], cap_y=1745),
    # Kit A8: Start closes the welcome and the home is on the edge of the screen (Honey, as picked; no chats yet, so the
    # perch is pulled in to its stub). A calm beat to land on it before the vlog's first bird (src/settle.js); 52 frames
    # bring the vlog back onto the grid.
    dict(id="op6_home", src="settle", dur=F52, map=lin(F52, 0.0, F52),
         cam=[(0, 1470, 956, 1912), (0.3, 1470, 956, 1912), (1.15, 2650, 630, 1150), (F52, 2650, 640, 1040)]),
]
