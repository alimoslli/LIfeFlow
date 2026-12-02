"""Flockmind film: the 3D shots (wait, scroll, reveal, lookaway, warm, payoff), using the same room, laptop and character
as the style test. Each shot keys its own camera, his pose and the room's light; the laptop shows the screen frames
written by film/render_film.mjs (out/film/tex/<shot>/fNNNN.png).

  xvfb-run -a -s "-screen 0 1280x720x24" python3 blender/film3d.py -- --shot wait [--res 40 --samples 4 --step 2 --frames 0,60]
Output: out/film/3d/<shot>/fNNNN.png (shot-local frames).
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
from mathutils import Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import character  # noqa: E402
import env  # noqa: E402
import scene  # noqa: E402
from util import box, ease_in_out, lerp, principled, rounded_slab, seg, smooth, smoother  # noqa: E402

FILM = json.load(open(os.path.join(ROOT, "film", "film.json")))
SHOTS = {s["id"]: s for s in FILM["shots"]}
OPEN = 106.0


def args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--shot", required=True)
    p.add_argument("--res", type=int, default=40)
    p.add_argument("--samples", type=int, default=4)
    p.add_argument("--shadows", action="store_true")
    p.add_argument("--step", type=int, default=1, help="render every Nth frame (the animatic holds the others)")
    p.add_argument("--frames", default="")
    return p.parse_args(argv)


# ---------------------------------------------------------------- props: chair, phone
def build_chair(coll):
    mat = principled("chair", (0.05, 0.05, 0.06), 0.5, sheen=0.3)
    back = rounded_slab("chair_back", 0.44, 0.05, 0.42, 0.02, bevel=0.01, mat=mat, z0=0.0, coll=coll)
    back.location = (0, -0.58, 0.62)
    back.rotation_euler = (math.radians(-10), 0, 0)
    for v in back.data.vertices:  # stand it up: the slab's thickness is along Y, height along Z
        v.co = Vector((v.co.x, v.co.z * 0.12 - 0.02, v.co.y * 8.4))
    seat = rounded_slab("chair_seat", 0.46, 0.44, 0.06, 0.04, bevel=0.01, mat=mat, z0=0.44, coll=coll)
    seat.location = (0, -0.42, 0)
    return back


def bone_parent(o, rig, loc, rot=(0, 0, 0)):
    """Parent to the right hand bone; loc is relative to the bone's tail (the middle knuckle), in hand axes."""
    o.parent = rig
    o.parent_type = "BONE"
    o.parent_bone = "hand.R"
    o.matrix_parent_inverse = Matrix.Identity(4)
    o.location = loc
    o.rotation_euler = rot


def build_phone(coll, rig):
    body = principled("phone_body", (0.02, 0.02, 0.025), 0.3, 0.6)
    glass, nodes, links, b = __import__("util").new_mat("phone_screen")
    b.inputs["Base Color"].default_value = (0.0, 0.0, 0.0, 1)
    b.inputs["Roughness"].default_value = 0.1
    b.inputs["Emission Color"].default_value = (0.55, 0.72, 1.0, 1)
    b.inputs["Emission Strength"].default_value = 2.5
    ph = rounded_slab("phone", 0.072, 0.150, 0.008, 0.009, bevel=0.002, mat=body, z0=-0.004, coll=coll)
    sc = rounded_slab("phone_screen", 0.066, 0.142, 0.0004, 0.007, bevel=0, mat=glass, z0=-0.0046, coll=coll)
    # the phone lies on the palm: center 5 cm along the fingers, screen facing out of the palm (-Z of the hand)
    for o in (ph, sc):
        bone_parent(o, rig, (0.0, -0.007, -0.024))  # the screen (the slab's -Z face) faces away from the palm
    light = bpy.data.lights.new("phone_light", "AREA")
    light.size, light.size_y, light.shape = 0.066, 0.14, "RECTANGLE"
    light.energy = 0.0
    light.color = (0.6, 0.75, 1.0)
    lo = bpy.data.objects.new("phone_light", light)
    bone_parent(lo, rig, (0.0, -0.007, -0.04))  # area light shines along its -Z: out of the screen
    coll.objects.link(lo)
    return dict(objs=[ph, sc], light=light)


def hand_q(fingers, back):
    """Hand rotation from the finger direction and the back-of-hand direction (world)."""
    y = Vector(fingers).normalized()
    z = Vector(back)
    z = (z - y * z.dot(y)).normalized()
    x = y.cross(z)
    return Matrix((x, y, z)).transposed().to_quaternion()


# ---------------------------------------------------------------- poses
FACE = Vector((0.0, -0.24, 1.19))


def pose_typing(sgn):
    top = env.DESK_Z + 0.0105 + 0.0015
    w = Vector((sgn * 0.083, env.LAP["y"] - env.LAP["d"] / 2 + 0.018, top + 0.013))
    return w, Quaternion((0, 0, 1), sgn * math.radians(-12)) @ Quaternion((1, 0, 0), math.radians(-9)), 0.42


def pose_desk(sgn, x=0.17, y=-0.10):
    return Vector((sgn * x, y, env.DESK_Z + 0.024)), Quaternion((0, 0, 1), sgn * math.radians(-25)) @ Quaternion((1, 0, 0), math.radians(-6)), 0.35


def pose_phone(phone_at, face=FACE):
    n = (face - phone_at).normalized()           # palm (and phone screen) face him
    up = Vector((0, 0.25, 1.0))
    q = hand_q(up - n * up.dot(n), -n)
    w = phone_at - q @ Vector((0.0, 0.055, -0.024))
    return w, q, 0.62


def pose_mug(at):
    q = hand_q(Vector((-0.35, 0.3, 0.2)), Vector((0.2, 0.2, 1.0)))
    return at, q, 0.75


class Keyer:
    def __init__(self, char):
        self.c = char
        self.rig = char["rig"]
        for n in ("hips", "chest", "head"):
            self.rig.pose.bones[n].rotation_mode = "XYZ"

    def hands(self, f, side, w, q, curl):
        c = self.c["ctl"][side]
        c["ik"].location = w
        c["ik"].keyframe_insert("location", frame=f)
        c["hand"].rotation_quaternion = q
        c["hand"].keyframe_insert("rotation_quaternion", frame=f)
        self.c["anim"].key_fingers(side, f, curl)

    def body(self, f, lean=0.0, twist=0.0, head=(0, 0, 0)):
        pb = self.rig.pose.bones
        pb["hips"].rotation_euler = (math.radians(lean * 0.4), 0, 0)
        pb["chest"].rotation_euler = (math.radians(lean), math.radians(twist), 0)
        pb["head"].rotation_euler = tuple(math.radians(v) for v in head)
        for n in ("hips", "chest", "head"):
            pb[n].keyframe_insert("rotation_euler", frame=f)


def mix(a, b, k):
    """Blend two hand poses (w, q, curl)."""
    return a[0].lerp(b[0], k), a[1].slerp(b[1], k), lerp(a[2], b[2], k)


# ---------------------------------------------------------------- per-shot animation
def shot_wait(n, K, cam, tgt, focus, lap, extras):
    for f in range(n + 1):
        t = f / 30
        tap = max(0.0, math.sin(t * 11.0)) ** 4
        wr, qr, cr = pose_desk(1, 0.185, 0.07)
        wr = wr + Vector((0, 0, 0.012 * tap))
        K.hands(f, "R", wr, qr, cr + 0.25 * tap)
        K.hands(f, "L", *pose_typing(-1))
        K.body(f, lean=2, head=(-6, 0, -2))
        k = ease_in_out(seg(t, 0, 4.0), 1.6)
        cam.location = Vector((0.42, -0.82, 1.45)).lerp(Vector((0.28, -0.42, 1.25)), k)
        tgt.location = Vector((0.0, 0.16, 0.88)).lerp(scene.screen_point(lap, 0.30, 0.25), k)
        focus.location = scene.screen_point(lap, 0.3, 0.25)
        for o in (cam, tgt, focus):
            o.keyframe_insert("location", frame=f)
        cam.data.lens = 40
        cam.data.keyframe_insert("lens", frame=f)


def shot_scroll(n, K, cam, tgt, focus, lap, extras):
    ph = extras["phone"]
    for f in range(n + 1):
        t = f / 30
        lean_k = smooth(seg(t, 0.2, 1.4))
        up_k = ease_in_out(seg(t, 0.5, 1.6))
        phone_at = Vector((0.02, 0.0, 0.95))
        start = pose_desk(1, 0.12, 0.02)
        hold = pose_phone(phone_at)
        thumb = 0.06 * max(0.0, math.sin(t * 7)) ** 6 if t > 1.8 else 0
        w, q, c = mix(start, hold, up_k)
        K.hands(f, "R", w, q, c + thumb)
        K.hands(f, "L", *pose_desk(-1, 0.16, -0.12))
        K.body(f, lean=lerp(2, -9, lean_k), twist=0, head=(lerp(-6, -24, up_k), 0, lerp(-2, 4, up_k)))
        ph["light"].energy = 0.5 * up_k
        ph["light"].keyframe_insert("energy", frame=f)
        # straight down from above: his hair, the phone glowing in his hands, the laptop going on without him
        cam.location = Vector((0.07, -0.10, 2.05)).lerp(Vector((0.06, -0.08, 1.90)), smooth(t / 4))
        tgt.location = Vector((0.03, 0.04, 0.88))
        focus.location = Vector((0.02, 0.0, 0.95))
        for o in (cam, tgt, focus):
            o.keyframe_insert("location", frame=f)
        cam.data.lens = 44
        cam.data.keyframe_insert("lens", frame=f)


def phone_pose_static(f, K, ph, energy=0.35, head=(-24, 0, 4), lean=-9, twist=0, phone_at=Vector((0.0, -0.10, 0.93))):
    t = f / 30
    thumb = 0.06 * max(0.0, math.sin(t * 7)) ** 6
    w, q, c = pose_phone(phone_at)
    K.hands(f, "R", w, q, c + thumb)
    K.hands(f, "L", *pose_desk(-1, 0.16, -0.12))
    K.body(f, lean=lean, twist=twist, head=head)
    ph["light"].energy = energy
    ph["light"].keyframe_insert("energy", frame=f)


def shot_reveal(n, K, cam, tgt, focus, lap, extras):
    HOME = (0.835, 0.62)
    home = scene.screen_point(lap, *HOME)
    nrm = (lap["pivot"].matrix_world.to_3x3() @ Vector((0, 0, -1))).normalized()
    for f in range(n + 1):
        t = f / 30
        phone_pose_static(f, K, extras["phone"])
        k = ease_in_out(seg(t, 0.1, 2.4), 2.2)
        c0, c1 = Vector((0.47, -0.84, 1.41)), home + nrm * 0.30 + Vector((-0.035, 0, 0.01))
        cam.location = c0.lerp(c1, k) if t < 2.4 else c1.lerp(home + nrm * 0.27 + Vector((-0.045, 0, 0.012)), smooth(seg(t, 2.4, 5.5)))
        tgt.location = Vector((0.0, 0.16, 0.88)).lerp(home + Vector((-0.004, 0, -0.012)), ease_in_out(seg(t, 0.0, 2.2), 2.0))
        focus.location = home
        for o in (cam, tgt, focus):
            o.keyframe_insert("location", frame=f)
        cam.data.lens = lerp(40, 46, k)
        cam.data.keyframe_insert("lens", frame=f)


def shot_lookaway(n, K, cam, tgt, focus, lap, extras):
    ph = extras["phone"]
    for f in range(n + 1):
        t = f / 30
        turn = ease_in_out(seg(t, 2.1, 2.9), 2.0)
        lower = ease_in_out(seg(t, 2.4, 3.3))
        phone_at = Vector((-0.10, -0.14, 0.96)).lerp(Vector((-0.06, -0.12, 0.90)), lower)
        w, q, c = pose_phone(phone_at, FACE + Vector((-0.02, 0, 0)))
        K.hands(f, "R", w, q, c)
        K.hands(f, "L", *pose_desk(-1, 0.18, -0.12))
        K.body(f, lean=-6, twist=lerp(14, 2, turn), head=(lerp(-26, -4, turn), lerp(22, -2, turn), lerp(6, 0, turn)))
        ph["light"].energy = 0.35 * (1 - 0.6 * lower)
        ph["light"].keyframe_insert("energy", frame=f)
        cam.location = Vector((0.26, -0.74, 1.31)).lerp(Vector((0.24, -0.66, 1.29)), smooth(seg(t, 2.0, 3.8)))
        tgt.location = Vector((0.05, 0.24, 0.97))
        focus.location = scene.screen_point(lap, 0.5, 0.55)
        for o in (cam, tgt, focus):
            o.keyframe_insert("location", frame=f)
        cam.data.lens = 44
        cam.data.keyframe_insert("lens", frame=f)


def warm_room(f, k, extras):
    spot, glow = bpy.data.lights["lamp_spot"], bpy.data.lights["lamp_glow"]
    spot.energy = lerp(30.0, 42.0, k)
    spot.color = (1.0, lerp(0.70, 0.60, k), lerp(0.42, 0.30, k))
    glow.energy = lerp(2.0, 5.0, k)
    for l in (spot, glow):
        l.keyframe_insert("energy", frame=f)
    spot.keyframe_insert("color", frame=f)


def shot_warm(n, K, cam, tgt, focus, lap, extras):
    mug_at = Vector((0.10, -0.12, 0.92))
    for f in range(n + 1):
        t = f / 30
        warm_room(f, smooth(seg(t, 0.0, 1.8)), extras)
        exhale = smooth(seg(t, 0.3, 1.6))
        K.hands(f, "R", *pose_mug(mug_at + Vector((0, 0, 0.01 * math.sin(t * 2)))))
        K.hands(f, "L", *pose_desk(-1, 0.16, -0.12))
        K.body(f, lean=lerp(-4, -10, exhale), head=(lerp(-6, 4, exhale), 0, lerp(0, -4, exhale)))
        cam.location = Vector((0.55, -1.05, 1.42)).lerp(Vector((0.62, -1.20, 1.47)), smooth(t / 2.6))
        tgt.location = Vector((0.0, -0.05, 1.0))
        focus.location = Vector((0.05, -0.2, 1.05))
        for o in (cam, tgt, focus):
            o.keyframe_insert("location", frame=f)
        cam.data.lens = 36
        cam.data.keyframe_insert("lens", frame=f)


def shot_payoff(n, K, cam, tgt, focus, lap, extras):
    HOME = (0.835, 0.62)
    home = scene.screen_point(lap, *HOME)
    nrm = (lap["pivot"].matrix_world.to_3x3() @ Vector((0, 0, -1))).normalized()
    mug_at = Vector((0.10, -0.12, 0.92))
    for f in range(n + 1):
        t = f / 30
        warm_room(f, 1.0, extras)
        K.hands(f, "R", *pose_mug(mug_at))
        K.hands(f, "L", *pose_desk(-1, 0.16, -0.12))
        K.body(f, lean=-10, twist=lerp(0, 10, smooth(seg(t, 1.0, 3.5))), head=(6, lerp(0, 18, smooth(seg(t, 1.0, 3.5))), -4))
        k = ease_in_out(seg(t, 0.2, 4.6), 2.0)
        c0 = home + nrm * 0.26 + Vector((-0.04, 0, 0.012))
        c1 = Vector((0.85, -1.55, 1.62))
        cam.location = c0.lerp(c1, k)
        tgt.location = (home + Vector((-0.004, 0, -0.012))).lerp(Vector((0.05, 0.10, 1.02)), ease_in_out(seg(t, 0.4, 4.6), 2.0))
        focus.location = home.lerp(Vector((0.0, -0.1, 1.0)), smooth(seg(t, 1.0, 4.0)))
        for o in (cam, tgt, focus):
            o.keyframe_insert("location", frame=f)
        cam.data.lens = lerp(46, 32, k)
        cam.data.keyframe_insert("lens", frame=f)


SHOT_FN = dict(wait=shot_wait, scroll=shot_scroll, reveal=shot_reveal, lookaway=shot_lookaway, warm=shot_warm, payoff=shot_payoff)


def main():
    a = args()
    s = SHOTS[a.shot]
    n = int(round(s["dur"] * 30))
    tex_dir = os.path.join(ROOT, "out", "film", "tex", a.shot)
    out_dir = os.path.join(ROOT, "out", "film", "3d", a.shot)
    raw = out_dir + "_raw"
    os.makedirs(out_dir, exist_ok=True)
    os.makedirs(raw, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    ra = argparse.Namespace(res=a.res, samples=a.samples, fast=False, no_blur=False)
    scene.setup_render(ra)
    sc = bpy.context.scene
    sc.frame_start, sc.frame_end = 0, n
    sc.eevee.use_shadows = a.shadows
    coll = sc.collection
    scene.LID = {f: OPEN for f in range(-5, 400)}
    env.build_room(coll)
    props = env.build_props(coll)
    lap = env.build_laptop(coll, os.path.join(tex_dir, "f0000.png"))
    scene.setup_lights(coll)
    depth_node = scene.setup_compositor(ra)
    for ob in bpy.data.objects:
        if ob.type == "LIGHT" and ob.name not in ("lamp_spot", "screen_light", "kicker"):
            ob.data.use_shadow = False
    cam, tgt, focus = scene.setup_camera(coll, lap)
    char = character.build(coll, lap, scene.TL, scene.lid_angle)
    build_chair(coll)
    extras = dict(phone=build_phone(coll, char["rig"]), props=props)
    if a.shot not in ("scroll", "reveal", "lookaway"):
        for o in extras["phone"]["objs"]:
            o.hide_render = True
    if a.shot in ("warm", "payoff"):  # the mug moves into his hand
        for name in ("mug", "mug_handle", "tea"):
            o = bpy.data.objects[name]
            # mug objects are built around their own origin at the desk; move their origin to the mug's base
            if name != "tea":
                bone_parent(o, char["rig"], (0.0, -0.02, -0.075), (math.radians(90), 0, 0))
            else:
                o.hide_render = True
        for o in props["steam"]["objs"]:
            o.hide_render = True
    lap["pivot"].rotation_euler = (-math.radians(OPEN), 0, 0)
    bpy.context.view_layer.update()
    # the screen is on, the keyboard softly lit
    lap["screen_nodes"]["wake"].outputs[0].default_value = 1.0
    lap["screen_light"].energy = 1.6
    lap["well"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.05
    K = Keyer(char)
    SHOT_FN[a.shot](n, K, cam, tgt, focus, lap, extras)
    scene.key_steam(props)
    import post
    frames = [int(x) for x in a.frames.split(",")] if a.frames else list(range(0, n + 1, a.step))
    times = []
    for f in frames:
        sc.frame_set(f)
        p = os.path.join(tex_dir, f"f{f:04d}.png")
        img = lap["screen_nodes"]["img"]
        if os.path.exists(p):
            img.filepath = p
            img.reload()
        depth_node.directory = raw + "/"
        depth_node.file_name = f"d{f:04d}_"
        sc.render.filepath = os.path.join(raw, f"f{f:04d}.png")
        t0 = time.time()
        bpy.ops.render.render(write_still=True)
        fwd = cam.matrix_world.to_3x3() @ Vector((0, 0, -1))
        fd = max(0.05, (focus.matrix_world.translation - cam.matrix_world.translation).dot(fwd))
        post.process(sc.render.filepath, os.path.join(raw, f"d{f:04d}_z.exr"), os.path.join(out_dir, f"f{f:04d}.png"), fd, 2.8, cam.data.lens, f, grain=0.6)
        # the animatic holds each rendered frame for the frames it skipped
        for k in range(1, a.step):
            if f + k <= n:
                import shutil
                shutil.copyfile(os.path.join(out_dir, f"f{f:04d}.png"), os.path.join(out_dir, f"f{f + k:04d}.png"))
        times.append(time.time() - t0)
        print(f"FRAME {a.shot} {f} {times[-1]:.1f}s", flush=True)
    print("RENDER_TIMES", a.shot, " ".join(f"{x:.1f}" for x in times), flush=True)


if __name__ == "__main__":
    main()
