"""The cut list (see "Flockmind - vlog shotlist.md"). Times in seconds; cameras in source px (2940x1912):
cam keys (t, cx, cy, h) where h is the crop height (width = h * 9/16). map: [(t_out, t_src)] (speed ramps)."""
CAPTION_FONT = "/usr/share/fonts/opentype/inter/Inter-SemiBold.otf"
# The end line under the wordmark is its own layer. The delivered cuts bake in the film kit's download line with
# FLOCKMIND_END_LINE="Get Flockmind on GitHub."; without the variable the ending is neutral (the name only). Any line can
# also be laid over the last seconds in an editor from the ready-made transparent "end line" PNGs.
import os  # noqa: E402
END_LINE = os.environ.get("FLOCKMIND_END_LINE", "")
DOWNLOAD_LINE = "Get Flockmind on GitHub."  # the film kit's download line (Act 1, shot A1)
END_LINE_OPTIONS = (DOWNLOAD_LINE, "Coming soon", "Available now")


def lin(dur, s0, s1):
    return [(0, s0), (dur, s1)]


SHOTS = [
    # ---- Part 1: the vlog
    dict(id="s01_hook", src="needs", dur=2.5, map=lin(2.5, 0.85, 3.35),
         cam=[(0, 2650, 700, 1250), (0.25, 2560, 720, 1250), (0.9, 1580, 790, 1150), (2.5, 1480, 790, 1000)], caps=[(0.45, 2.5, "my agent just flew over to get me")]),
    dict(id="s02_day", src="morning", dur=2.0, map=lin(2.0, 0.0, 2.0),
         cam=[(0, 2050, 956, 1912), (2.0, 2400, 820, 1640)], caps=[(0.2, 2.0, "day 12 of building my habit app")]),
    dict(id="s03a_start", src="morning", dur=1.0, map=lin(1.0, 1.95, 2.95), cam=[(0, 2690, 600, 960), (1, 2700, 600, 930)], caps=[(0.05, 1.0, "1 agent on it")]),
    dict(id="s03b_start", src="morning", dur=1.0, map=lin(1.0, 3.15, 4.15), cam=[(0, 2680, 600, 960), (1, 2675, 600, 940)], caps=[(0.0, 1.0, "2 agents on it")]),
    dict(id="s03c_start", src="morning", dur=1.0, map=lin(1.0, 4.35, 5.35), cam=[(0, 2660, 600, 980), (1, 2650, 600, 960)], caps=[(0.0, 1.0, "3 agents on it")]),
    dict(id="s03d_start", src="morning", dur=1.0, map=lin(1.0, 5.55, 6.55), cam=[(0, 2640, 605, 1000), (1, 2630, 610, 1030)], caps=[(0.0, 1.0, "4 agents on it")]),
    dict(id="s04_more", src="morning", dur=1.5, map=[(0, 6.6), (0.6, 7.9), (1.5, 10.4)],
         cam=[(0, 2560, 640, 1300), (1.5, 2480, 640, 1450)], caps=[(0.1, 1.5, "ok, six")]),
    dict(id="s05_point", src="morning", dur=2.5, map=lin(2.5, 11.0, 14.3),
         cam=[(0, 2680, 600, 980), (1.2, 2660, 600, 980), (2.5, 2600, 600, 1000)], caps=[(0.15, 2.5, "point at one to see what it's doing")]),
    dict(id="s06_coffee", src="morning", dur=1.5, map=[(0, 14.3), (1.5, 21.8)],
         cam=[(0, 2300, 956, 1912), (1.5, 2250, 956, 1912)], caps=[(0.05, 1.5, "coffee while they cook")]),
    dict(id="s07_needs", src="needs", dur=1.0, map=lin(1.0, 0.75, 1.75),
         cam=[(0, 2560, 760, 1300), (0.25, 2500, 770, 1300), (1.0, 1650, 800, 1200)], caps=[(0.2, 1.0, "oh. codex needs me")]),
    dict(id="s07b_sign", src="needs", dur=1.0, map=lin(1.0, 1.75, 2.75),
         stack=([(0, 1470, 760, 640), (1.0, 1470, 760, 610)], [(0, 2523, 800, 650), (1.0, 2523, 800, 640)]),
         caps=[(0.0, 1.0, "oh. codex needs me")], cap_y=880),
    dict(id="s08_two", src="needs", dur=2.0, map=lin(2.0, 3.3, 5.3),
         cam=[(0, 1700, 830, 1350), (2.0, 1620, 820, 1300)], caps=[(0.35, 2.0, "and claude")]),
    dict(id="s09_tap", src="needs", dur=2.5, map=[(0, 5.3), (2.5, 7.95)],
         cam=[(0, 1590, 760, 1250), (2.5, 1535, 690, 1200)], caps=[(0.6, 2.5, "tap. take me there.")]),
    dict(id="s10a_slide", src="codexclip", dur=1.0, map=lin(1.0, 0.0, 1.0),
         cam=[(0, 1900, 900, 1912), (1.0, 2000, 900, 1912)]),
    dict(id="s10b_approve", src="codexclip", dur=2.5, map=[(0, 1.0), (2.5, 4.0)],
         stack=([(0, 1640, 600, 1180), (2.5, 1630, 600, 1150)], [(0, 2500, 1290, 780), (2.5, 2520, 1300, 740)]), cap_y=860,
         caps=[(0.1, 2.5, "approve it in codex")]),
    dict(id="s11_eggs", src="eggs", dur=3.5, map=[(0, 0.3), (3.5, 5.3)],
         cam=[(0, 2560, 660, 1250), (3.5, 2610, 690, 1150)], caps=[(0.4, 3.5, "every finished task becomes an egg")]),
    dict(id="s12_list", src="rec3", dur=3.0, map=lin(3.0, 4.0, 7.0), clean="rec3",
         cam=[(0, 2520, 860, 1500), (3.0, 2535, 850, 1440)], cap_y=330, caps=[(0.5, 3.0, "and here's what they did today")]),
    dict(id="s13_toss", src="rec3", dur=1.5, map=lin(1.5, 0.95, 2.45), clean="rec3",
         cam=[(0, 2480, 760, 1500), (1.5, 2460, 740, 1500)], caps=[(0.1, 1.5, "plus a little game while i wait")]),
    # ---- Part 2: the reveal
    dict(id="s14_murm", src="rec1", dur=3.0, map=lin(3.0, 230.5, 233.8), clean="mur",
         cam=[(0, 2360, 1000, 1912), (3.0, 2330, 1000, 1912)], caps=[(0.3, 3.0, "people keep asking about the birds")]),
    dict(id="s15a_name", src="rec2", dur=2.5, map=lin(2.5, 0.4, 2.9),
         cam=[(0, 1330, 690, 1420), (2.5, 1320, 680, 1340)], caps=[(0.2, 2.5, "it's called flockmind")]),
    dict(id="s15b_homes", src="rec2", dur=2.5, map=[(0, 4.4), (2.5, 16.4)],
         stack=([(0, 1470, 1290, 1000), (2.5, 1470, 1290, 1000)], [(0, 2700, 700, 560), (2.5, 2700, 700, 560)]),
         caps=[(0.1, 2.5, "every chat gets a bird. pick a home")], cap_y=850),
    dict(id="s16_made", src="rec2", dur=2.5, map=lin(2.5, 49.45, 51.95), clean="party2",
         cam=[(0, 1520, 760, 1300), (2.5, 1470, 740, 1150)], caps=[(0.2, 1.4, "i made it."), (1.45, 2.5, "and it throws a party")]),
    dict(id="s17_party", src="rec2", dur=10.0, map=lin(10.0, 52.0, 62.0), clean="party2",
         cam=[(0, 1470, 760, 1450), (1.5, 1470, 880, 1700), (3.5, 1470, 1180, 1912), (5.5, 1470, 1440, 1150), (7.5, 1470, 1300, 1500), (10.0, 1470, 1000, 1912)],
         caps=[(7.6, 10.0, "it's launching")], cap_y=560),
    # the end card, used only while the Blender ending isn't there (assemble.py drops it when out/bookend_end.mp4 exists)
    dict(id="s18_end", src="rec2", dur=3.5, map=lin(3.5, 61.6, 65.1), clean="party2", fallback_end=True, title=True,
         cam=[(0, 1470, 1000, 1700), (3.5, 1470, 980, 1912)]),
]

# ---- The opening (a separate, swappable segment that runs BEFORE the vlog; assemble.py adds it with FLOCKMIND_OPENING=1).
# Act 1 of the film kit on the recreated Mac (opening/scene.html, src "opening"): the releases page, the drag to
# Applications, the Mac's "Not Opened" warning, Privacy & Security > Open Anyway, then the app's three welcome steps.
# Captions are the kit's own words, in its order.
OPENING = [
    dict(id="op1_github", src="opening", dur=2.4, map=lin(2.4, 0.0, 2.4),
         cam=[(0, 1470, 956, 1912), (0.3, 1470, 956, 1912), (1.4, 1330, 600, 1250), (2.4, 1320, 600, 1220)], caps=[(0.1, 2.4, "Get Flockmind on GitHub.")], cap_y=1740),
    dict(id="op2_drag", src="opening", dur=2.2, map=lin(2.2, 2.4, 4.6),
         cam=[(0, 1470, 956, 1912), (2.2, 1460, 900, 1800)], caps=[(0.05, 2.2, "Drag it into Applications.")], cap_y=1740),
    dict(id="op3_warning", src="opening", dur=1.3, map=lin(1.3, 4.6, 5.9),
         cam=[(0, 1470, 956, 1912), (1.3, 1470, 900, 1780)], caps=[(0.0, 1.3, "The first time, your Mac checks with you.")], cap_y=1700),
    dict(id="op4_open", src="opening", dur=2.1, map=lin(2.1, 5.9, 8.0),
         cam=[(0, 1610, 956, 1912), (2.1, 1610, 956, 1912)], caps=[(0.0, 2.1, "Privacy & Security, Open Anyway. Just once.")], cap_y=1700),
    dict(id="op5a_home", src="opening", dur=1.0, map=lin(1.0, 8.0, 9.0), cam=[(0, 1470, 956, 1912), (1.0, 1470, 956, 1912)], caps=[(0.0, 1.0, "Pick a home for your birds.")], cap_y=1745),
    dict(id="op5b_connect", src="opening", dur=1.0, map=lin(1.0, 9.0, 9.95), cam=[(0, 1470, 956, 1912), (1.0, 1470, 956, 1912)], caps=[(0.0, 1.0, "Connect your AI in one line.")], cap_y=1745),
    dict(id="op5c_allow", src="opening", dur=0.9, map=lin(0.9, 9.95, 10.85), cam=[(0, 1470, 956, 1912), (0.9, 1470, 956, 1912)], caps=[(0.0, 0.9, "Let its bird sit with you.")], cap_y=1745),
]
