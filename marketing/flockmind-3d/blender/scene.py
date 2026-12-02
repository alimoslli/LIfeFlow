"""Flockmind 3D style test: a dark, cosy desk at night. He opens his laptop, the screen wakes, and Flockmind's home
slides out on the right edge with the birds settling at their little laptops.

Re-runnable from scratch. Builds the whole scene, keys the animation, and renders.
  xvfb-run -a -s "-screen 0 1280x720x24" python3 blender/scene.py -- --frames 0,60,140 [--res 50] [--samples 32]
  xvfb-run -a -s "-screen 0 1280x720x24" python3 blender/scene.py -- --range 0 149 --samples 48
  ... --save out/scene.blend  (also writes the .blend)
Frames are 0-based (0..149) and match timeline.json and the screen frames in out/screen/fNNNN.png.
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
from mathutils import Euler, Matrix, Quaternion, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import env  # noqa: E402
from util import clamp, ease_in, ease_in_out, ease_out, lerp, seg, smooth, smoother, vlerp  # noqa: E402

TL = json.load(open(os.path.join(ROOT, "timeline.json")))
SCREEN_DIR = os.path.join(ROOT, "out", "screen")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--frames", default="")
    p.add_argument("--range", nargs=2, type=int)
    p.add_argument("--res", type=int, default=100)
    p.add_argument("--samples", type=int, default=48)
    p.add_argument("--out", default=os.path.join(ROOT, "out", "frames"))
    p.add_argument("--save", default="")
    p.add_argument("--no-char", action="store_true")
    p.add_argument("--no-blur", action="store_true")
    p.add_argument("--debugcam", default="", help="x,y,z,tx,ty,tz,lens: a fixed camera to check the layout")
    p.add_argument("--fast", action="store_true", help="previews: no shadows, no compositor depth of field")
    return p.parse_args(argv)


# ---------------------------------------------------------------- the lid: lifted by hand, then it swings to its stop and settles
def lid_curve():
    L = TL["lid"]
    g, rel, open_a = L["grip"], L["release"], L["openAngle"]
    lift_to = 84.0
    ang = {}
    for f in range(0, g + 1):
        ang[f] = 0.0
    # hand phase: slow to start (the lid has weight and the hinge is stiff), then quicker
    for f in range(g, rel + 1):
        u = seg(f, g, rel)
        ang[f] = lift_to * (0.55 * ease_in(u, 2.2) + 0.45 * ease_in_out(u, 1.8))
    # after release: a damped spring to the hinge's resting angle, with a touch of overshoot
    th = ang[rel]
    w = ang[rel] - ang[rel - 1]
    k, c, sub = 0.055, 0.30, 20
    for f in range(rel + 1, TL["frames"] + 2):
        for _ in range(sub):
            a = -k * (th - open_a) - c * w
            w += a / sub
            th += w / sub
        ang[f] = th
    return ang


LID = None


def lid_angle(f):
    return LID[max(0, min(int(f), max(LID)))]


# ---------------------------------------------------------------- scene setup
def setup_render(a):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x = 1080
    sc.render.resolution_y = 1920
    sc.render.resolution_percentage = a.res
    sc.render.fps = TL["fps"]
    sc.frame_start, sc.frame_end = 0, TL["frames"] - 1
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_depth = "8"
    ee = sc.eevee
    ee.taa_render_samples = a.samples
    # On this CPU (software GL) EEVEE's depth of field and ray tracing cost the most, so: no ray tracing,
    # shadows only from the lights that need them, and depth of field done in the compositor from the depth pass.
    ee.use_raytracing = False
    ee.use_fast_gi = False
    ee.use_shadows = not a.fast
    ee.shadow_ray_count = 1
    ee.shadow_step_count = 6
    ee.shadow_resolution_scale = 0.75
    ee.volumetric_tile_size = "8"
    sc.render.use_motion_blur = not a.no_blur
    sc.render.motion_blur_shutter = 0.35
    ee.motion_blur_steps = 1
    sc.render.film_transparent = False
    vs = sc.view_settings
    vs.view_transform = "AgX"
    looks = [l.identifier for l in type(vs).bl_rna.properties["look"].enum_items] if False else None
    try:
        vs.look = "AgX - Medium High Contrast"
    except TypeError:
        pass
    vs.exposure = 0.0
    vs.gamma = 1.0
    sc.view_layers[0].use_pass_z = True
    w = bpy.data.worlds.new("night")
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.006, 0.008, 0.016, 1)
    bg.inputs[1].default_value = 1.0
    sc.world = w


def setup_compositor(a):
    """The compositor only passes the image through and writes the depth pass; the lens work is done in post.py."""
    sc = bpy.context.scene
    ng = bpy.data.node_groups.new("comp", "CompositorNodeTree")
    ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    sc.compositing_node_group = ng
    rl = ng.nodes.new("CompositorNodeRLayers")
    out = ng.nodes.new("NodeGroupOutput")
    ng.links.new(rl.outputs["Image"], out.inputs[0])
    fo = ng.nodes.new("CompositorNodeOutputFile")
    fo.name = "depth_out"
    fo.format.media_type = "IMAGE"
    fo.format.file_format = "OPEN_EXR"
    fo.format.color_mode = "BW"
    fo.format.color_depth = "32"
    fo.file_output_items.new("FLOAT", "z")
    ng.links.new(rl.outputs["Depth"], fo.inputs["z"])
    fo.mute = a.fast
    return fo


def setup_lights(coll):
    # moonlit city fill through the window (cool), and a faint cool bounce from the room
    for name, loc, rot, size, energy, color in [
        ("window_fill", (0.65, 0.95, 1.7), (math.radians(-110), 0, math.radians(10)), (1.4, 1.3), 18.0, (0.42, 0.55, 1.0)),
        ("room_bounce", (-0.6, -1.4, 1.9), (math.radians(55), 0, math.radians(-30)), (1.5, 1.5), 3.0, (0.55, 0.6, 0.9)),
    ]:
        ld = bpy.data.lights.new(name, "AREA")
        ld.shape = "RECTANGLE"
        ld.size, ld.size_y = size
        ld.energy = energy
        ld.color = color
        ob = bpy.data.objects.new(name, ld)
        ob.location = loc
        ob.rotation_euler = rot
        coll.objects.link(ob)
    # a warm kicker from the lamp side onto his hair and shoulder
    ld = bpy.data.lights.new("kicker", "SPOT")
    ld.energy = 22.0
    ld.color = (1.0, 0.62, 0.36)
    ld.spot_size = math.radians(40)
    ld.spot_blend = 1.0
    ld.shadow_soft_size = 0.15
    ob = bpy.data.objects.new("kicker", ld)
    ob.location = (-0.55, 0.35, 1.45)
    coll.objects.link(ob)
    tgt = bpy.data.objects.new("kicker_target", None)
    tgt.location = (0.0, -0.32, 1.2)
    coll.objects.link(tgt)
    c = ob.constraints.new("TRACK_TO")
    c.target = tgt
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"


def screen_point(lap, u, v, depth=0.0):
    """World position of a point on the display (u, v in 0..1, v=1 at the top) at the lid's current angle (needs a depsgraph update)."""
    sw, sh, y_bottom = 0.2864, 0.1790, -0.0150
    p = Vector(((u - 0.5) * sw, y_bottom - v * sh, -0.00045 - depth))
    return lap["pivot"].matrix_world @ p


def setup_camera(coll, lap):
    cam_d = bpy.data.cameras.new("cam")
    cam_d.lens = 42
    cam_d.sensor_fit = "AUTO"
    cam_d.sensor_width = 36
    cam_d.dof.use_dof = False  # EEVEE's own DOF is off; the compositor reads these settings
    cam_d.dof.aperture_fstop = 2.0
    cam_d.dof.aperture_blades = 7
    cam_d.dof.aperture_rotation = math.radians(10)
    cam_d.clip_start = 0.02
    cam = bpy.data.objects.new("cam", cam_d)
    coll.objects.link(cam)
    bpy.context.scene.camera = cam
    target = bpy.data.objects.new("cam_target", None)
    coll.objects.link(target)
    focus = bpy.data.objects.new("cam_focus", None)
    coll.objects.link(focus)
    cam_d.dof.focus_object = focus
    c = cam.constraints.new("TRACK_TO")
    c.target = target
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    return cam, target, focus


def key_lid_and_camera(lap, cam, target, focus, char=None):
    sc = bpy.context.scene
    pivot = lap["pivot"]
    p0, p1 = TL["camera"]["push"]
    S = TL["screen"]
    N = TL["frames"]
    # camera positions (world): over his right shoulder, then a push toward the right edge of the screen
    C0 = Vector((0.47, -0.84, 1.41))
    C0b = Vector((0.45, -0.79, 1.39))  # slow drift during the opening
    for f in range(-2, N + 3):
        pivot.rotation_euler = (-math.radians(lid_angle(f)), 0, 0)
        pivot.keyframe_insert("rotation_euler", frame=f, index=0)
    sc.frame_set(0)
    # where the home sits on the screen once the lid is open (u, v)
    HOME_UV = (0.835, 0.62)
    for f in range(-2, N + 3):
        sc.frame_set(max(0, min(N - 1, f)))
        bpy.context.view_layer.update()
        k_drift = smooth(seg(f, 0, p0 + 10))
        c_open = C0.lerp(C0b, k_drift)
        t_open = Vector((0.0, 0.14, env.DESK_Z + 0.10)).lerp(Vector((0.01, 0.18, env.DESK_Z + 0.15)), smooth(seg(f, 20, 70)))
        # the close framing on the home: straight-on-ish to the screen's right side, slightly from his side
        home = screen_point(lap, *HOME_UV)
        nrm = (pivot.matrix_world.to_3x3() @ Vector((0, 0, -1))).normalized()
        c_close = home + nrm * 0.30 + Vector((-0.035, 0, 0.01))
        c_close2 = home + nrm * 0.275 + Vector((-0.045, 0, 0.012))
        k = ease_in_out(seg(f, p0, p1), 2.2)
        c = c_open.lerp(c_close, k)
        if f > p1:
            c = c_close.lerp(c_close2, smooth(seg(f, p1, N + 10)))
        t = t_open.lerp(home + Vector((-0.004, 0, -0.012)), ease_in_out(seg(f, p0 - 6, p1 - 4), 2.0))
        cam.location = c
        target.location = t
        cam.keyframe_insert("location", frame=f)
        target.keyframe_insert("location", frame=f)
        # focus: the lid edge and hands, then the screen
        fz = lap["pivot"].matrix_world @ Vector((0.05, -lap["lid_len"] * 0.97, 0))
        focus.location = fz.lerp(home, smooth(seg(f, S["wake"] - 4, S["wake"] + 18)))
        focus.keyframe_insert("location", frame=f)
        # focal length eases a touch longer on the push (compresses, keeps lines clean)
        cam.data.lens = lerp(38, 46, ease_in_out(seg(f, p0, p1)))
        cam.data.keyframe_insert("lens", frame=f)
        cam.data.dof.aperture_fstop = lerp(2.8, 3.2, ease_in_out(seg(f, p0, p1)))
        cam.data.dof.keyframe_insert("aperture_fstop", frame=f)


def key_screen(lap):
    S = TL["screen"]
    wake = lap["screen_nodes"]["wake"].outputs[0]
    sl = lap["screen_light"]
    for f in range(-2, TL["frames"] + 3):
        k = smoother(seg(f, S["wake"], S["wake"] + S["wakeDur"]))
        # a soft fade-up: the backlight comes on gently
        wake.default_value = 1.0 * k
        wake.keyframe_insert("default_value", frame=f)
        sl.energy = 1.6 * k
        sl.keyframe_insert("energy", frame=f)
        lap["well"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 0.05 * smoother(seg(f, S["wake"] + 4, S["wake"] + 26))
        lap["well"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].keyframe_insert("default_value", frame=f)


def set_screen_frame(lap, f):
    path = os.path.join(SCREEN_DIR, f"f{f:04d}.png")
    img = lap["screen_nodes"]["img"]
    if os.path.exists(path) and img.filepath != path:
        img.filepath = path
        img.reload()


def key_steam(props):
    st = props["steam"]
    nz = st["noise"]
    for f in (0, TL["frames"]):
        nz.inputs["W"].default_value = f / 30 * 0.6
        nz.inputs["W"].keyframe_insert("default_value", frame=f)
        st["mapping"].inputs["Location"].default_value = (0, -f / 30 * 0.5, 0)
        st["mapping"].inputs["Location"].keyframe_insert("default_value", frame=f)
    for fc in env_fcurves(nz.id_data):
        for kp in fc.keyframe_points:
            kp.interpolation = "LINEAR"


def env_fcurves(idb):
    from util import iter_fcurves
    ad = idb.animation_data
    return list(iter_fcurves(ad.action)) if ad and ad.action else []


def main():
    global LID
    a = parse_args()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    setup_render(a)
    coll = bpy.context.scene.collection
    LID = lid_curve()
    os.makedirs(a.out, exist_ok=True)
    first = os.path.join(SCREEN_DIR, "f0000.png")
    if not os.path.exists(first):
        first = sorted(os.listdir(SCREEN_DIR))[0]
        first = os.path.join(SCREEN_DIR, first)
    t0 = time.time()
    env.build_room(coll)
    props = env.build_props(coll)
    lap = env.build_laptop(coll, first)
    setup_lights(coll)
    depth_node = setup_compositor(a)
    for ob in bpy.data.objects:  # only the lamp, the screen and the kicker cast shadows
        if ob.type == "LIGHT" and ob.name not in ("lamp_spot", "screen_light", "kicker"):
            ob.data.use_shadow = False
    cam, target, focus = setup_camera(coll, lap)
    char = None
    if not a.no_char:
        import character
        char = character.build(coll, lap, TL, lid_angle)
    key_lid_and_camera(lap, cam, target, focus, char)
    key_screen(lap)
    key_steam(props)
    if char:
        char["animate"]()
    if a.debugcam:
        v = [float(x) for x in a.debugcam.split(",")]
        for ob in (cam, target):
            ob.animation_data_clear()
        cam.data.animation_data_clear()
        cam.location, target.location = v[0:3], v[3:6]
        cam.data.lens = v[6] if len(v) > 6 else 35
    print(f"BUILD_SECONDS {time.time() - t0:.1f}", flush=True)
    if a.save:
        bpy.ops.wm.save_as_mainfile(filepath=a.save)
    frames = []
    if a.frames:
        frames = [int(x) for x in a.frames.split(",") if x != ""]
    if a.range:
        frames = list(range(a.range[0], a.range[1] + 1))
    sc = bpy.context.scene
    times = []
    raw = os.path.join(os.path.dirname(a.out.rstrip("/")), os.path.basename(a.out.rstrip("/")) + "_raw")
    os.makedirs(raw, exist_ok=True)
    import post
    for f in frames:
        sc.frame_set(f)
        set_screen_frame(lap, f)
        depth_node.directory = raw + "/"
        depth_node.file_name = f"d{f:04d}_"
        sc.render.filepath = os.path.join(raw if not a.fast else a.out, f"f{f:04d}.png")
        t = time.time()
        bpy.ops.render.render(write_still=True)
        t_r = time.time() - t
        if not a.fast:
            fwd = cam.matrix_world.to_3x3() @ Vector((0, 0, -1))
            focus_d = max(0.05, (focus.matrix_world.translation - cam.matrix_world.translation).dot(fwd))
            post.process(sc.render.filepath, os.path.join(raw, f"d{f:04d}_z.exr"), os.path.join(a.out, f"f{f:04d}.png"),
                         focus_d, cam.data.dof.aperture_fstop, cam.data.lens, f)
        times.append(time.time() - t)
        print(f"FRAME {f} {times[-1]:.1f}s (render {t_r:.1f}s)", flush=True)
    if times:
        print("RENDER_TIMES", " ".join(f"{x:.1f}" for x in times), flush=True)


if __name__ == "__main__":
    main()
