"""Flockmind vlog bookends: a laptop on a desk at night, with a chroma-green screen and per-frame corner positions.

  opening  camera glides in and dives into the screen until it fills the 9:16 frame (hand-over to the screen recording)
  ending   starts filling the frame with the screen, pulls back to the laptop on the desk, with room for a title at the top

Each frame is rendered once (beauty + depth + screen matte/UV AOVs) and finished by post.py into two versions:
  <out>/<shot>_green/fNNNN.png   the screen is exact #00ff00 (no grain, no glow, no reflections on it)
  <out>/<shot>_test/fNNNN.png    the same frame with the test card mapped through Blender's own screen UVs
  <out>/<shot>_corners/fNNNN.json  the screen's corners in pixels [[x,y] TL, TR, BR, BL] (merged later by assemble.py)
Resumable: frames whose three outputs exist are skipped.

  xvfb-run -a -s "-screen 0 1280x720x24" python3 blender/bookends.py -- --shot open --frames 0,60,119 [--res 50] [--samples 24]
  xvfb-run -a -s "-screen 0 1280x720x24" python3 blender/bookends.py -- --shot end --range 0 119
"""
import argparse
import json
import math
import os
import sys
import time

import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import env  # noqa: E402
from util import clamp, ease_in_out, lerp, seg, smooth  # noqa: E402

FPS = 30
FRAMES = {"open": 120, "end": 120}
LID_ANGLE = 110.0  # degrees from closed
W, H = 1080, 1920
DEFAULT_OUT = "/tmp/claude-0/-home-user/77458121-78bd-5404-8e7b-4f5218da6002/scratchpad/flockmind-vlog"
# how much the screen overfills the frame's height at the hand-over (1.0 = exactly; a little more hides the bezel safely)
FILL = 1.035
END_LENS = 30.0


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--shot", choices=["open", "end"], required=True)
    p.add_argument("--frames", default="")
    p.add_argument("--range", nargs=2, type=int)
    p.add_argument("--step", type=int, default=1)
    p.add_argument("--res", type=int, default=100)
    p.add_argument("--samples", type=int, default=32)
    p.add_argument("--out", default=DEFAULT_OUT)
    p.add_argument("--tag", default="", help="suffix for the output folders (previews)")
    p.add_argument("--fast", action="store_true", help="layout previews: no shadows, no post")
    p.add_argument("--force", action="store_true", help="re-render frames that already exist")
    p.add_argument("--save", default="")
    p.add_argument("--debugcam", default="", help="x,y,z,tx,ty,tz,lens: a fixed camera to check the layout")
    return p.parse_args(argv)


# ---------------------------------------------------------------- render setup
def setup_render(a, nframes):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.render.resolution_x, sc.render.resolution_y = W, H
    sc.render.resolution_percentage = a.res
    sc.render.fps = FPS
    sc.frame_start, sc.frame_end = 0, nframes - 1
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_depth = "16"
    sc.render.image_settings.compression = 15
    ee = sc.eevee
    ee.taa_render_samples = a.samples
    ee.use_raytracing = False
    ee.use_fast_gi = False
    ee.use_shadows = not a.fast
    ee.shadow_ray_count = 1
    ee.shadow_step_count = 6
    ee.shadow_resolution_scale = 0.75
    sc.render.use_motion_blur = True
    sc.render.motion_blur_shutter = 0.5  # 180 degrees
    ee.motion_blur_steps = 1
    sc.render.film_transparent = False
    vs = sc.view_settings
    vs.view_transform = "AgX"
    try:
        vs.look = "AgX - Medium High Contrast"
    except TypeError:
        pass
    vs.exposure = 0.0
    vl = sc.view_layers[0]
    vl.use_pass_z = True
    for name, kind in ((env.AOV_UV, "COLOR"),):
        aov = vl.aovs.add()
        aov.name = name
        aov.type = kind
    w = bpy.data.worlds.new("night")
    w.use_nodes = True
    bg = w.node_tree.nodes["Background"]
    bg.inputs[0].default_value = (0.005, 0.007, 0.014, 1)
    bg.inputs[1].default_value = 1.0
    sc.world = w


def setup_compositor(a):
    """Pass the image through; write depth, the screen matte and the screen UVs as float EXRs for post.py."""
    sc = bpy.context.scene
    ng = bpy.data.node_groups.new("comp", "CompositorNodeTree")
    ng.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
    sc.compositing_node_group = ng
    rl = ng.nodes.new("CompositorNodeRLayers")
    out = ng.nodes.new("NodeGroupOutput")
    ng.links.new(rl.outputs["Image"], out.inputs[0])
    fo = ng.nodes.new("CompositorNodeOutputFile")
    fo.name = "aux_out"
    fo.format.media_type = "IMAGE"
    fo.format.file_format = "OPEN_EXR"
    fo.format.color_mode = "RGB"
    fo.format.color_depth = "32"
    fo.format.exr_codec = "ZIP"
    for kind, name, src in (("FLOAT", "z", "Depth"), ("VECTOR", "uv", env.AOV_UV)):
        fo.file_output_items.new(kind, name)
        ng.links.new(rl.outputs[src], fo.inputs[name])
    fo.mute = a.fast
    return fo


def setup_lights(coll):
    # moonlit city fill through the window (cool), a faint cool bounce from the room, and a soft warm rim from behind-left
    for name, loc, rot, size, energy, color in [
        ("window_fill", (0.15, 0.95, 1.7), (math.radians(-110), 0, math.radians(-5)), (1.4, 1.3), 10.0, (0.42, 0.55, 1.0)),
        ("room_bounce", (0.2, -1.6, 1.6), (math.radians(70), 0, math.radians(0)), (1.5, 1.0), 1.2, (0.55, 0.6, 0.9)),
    ]:
        ld = bpy.data.lights.new(name, "AREA")
        ld.shape = "RECTANGLE"
        ld.size, ld.size_y = size
        ld.energy = energy
        ld.color = color
        ld.use_shadow = False
        ob = bpy.data.objects.new(name, ld)
        ob.location = loc
        ob.rotation_euler = rot
        ld.specular_factor = 0.15
        coll.objects.link(ob)
    # a faint warm fill from the front-left, low: the lamp's bounce off the desk; it gives the mug and the laptop's front edge shape
    ld = bpy.data.lights.new("front_fill", "AREA")
    ld.shape = "DISK"
    ld.size = 0.8
    ld.energy = 2.2
    ld.color = (1.0, 0.72, 0.48)
    ld.specular_factor = 0.2
    ld.use_shadow = False
    ob = bpy.data.objects.new("front_fill", ld)
    ob.location = (-0.6, -0.9, 0.95)
    ob.rotation_euler = (math.radians(80), 0, math.radians(-35))
    coll.objects.link(ob)
    # a thin cool edge light from the window side that draws the laptop's silhouette (chamfers, lid edge)
    ld = bpy.data.lights.new("edge", "AREA")
    ld.shape = "RECTANGLE"
    ld.size, ld.size_y = 0.6, 0.25
    ld.energy = 6.0
    ld.color = (0.55, 0.68, 1.0)
    ld.use_shadow = False
    ob = bpy.data.objects.new("edge", ld)
    ob.location = (0.55, 0.62, 1.05)
    coll.objects.link(ob)
    tgt = bpy.data.objects.new("edge_target", None)
    tgt.location = (0.0, 0.15, env.DESK_Z + 0.02)
    coll.objects.link(tgt)
    c = ob.constraints.new("TRACK_TO")
    c.target = tgt
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"


# ---------------------------------------------------------------- camera
def screen_frame(lap):
    """Centre, outward normal (towards the viewer), up and right vectors of the display in world space."""
    c = env.screen_corners_world(lap)
    centre = sum(c, Vector()) / 4
    right = (c[1] - c[0]).normalized()
    up = (c[0] - c[3]).normalized()
    normal = right.cross(up).normalized()
    if normal.y > 0:
        normal = -normal
    return centre, normal, up, right


def bezier(p0, p1, p2, p3, t):
    u = 1 - t
    return p0 * u ** 3 + p1 * 3 * u * u * t + p2 * 3 * u * t * t + p3 * t ** 3


def fill_distance(lens):
    """Distance along the normal at which the screen's height covers the frame's height FILL times (sensor fit is vertical)."""
    sensor_h = 36.0
    return env.SCREEN_H * lens / (sensor_h / FILL)


class Rig:
    def __init__(self, lap):
        self.S, self.n, self.up, self.right = screen_frame(lap)
        self.d_end = fill_distance(END_LENS)

    def pose(self, shot, f, n_frames):
        """(camera position, look-at point, lens, f-stop) for frame f."""
        S, n = self.S, self.n
        t = f / (n_frames - 1)
        desk_look = Vector((0.0, 0.17, env.DESK_Z + 0.12))
        if shot == "open":
            # start: low, front-right, past the mug; a slow glide that swings onto the screen's axis, then the dive
            pa = Vector((0.44, -0.74, env.DESK_Z + 0.38))
            p1 = Vector((0.30, -0.62, env.DESK_Z + 0.33))
            p2 = S + n * 0.40
            p3 = S + n * self.d_end
            # time warp: a calm first half, the dive accelerating through the middle, a soft landing on the hand-over
            u = ease_in_out(t, 1.8)
            pos = bezier(pa, p1, p2, p3, u)
            k_look = smooth(seg(t, 0.05, 0.72))
            look = desk_look.lerp(S, k_look)
            lens = lerp(45.0, END_LENS, smooth(seg(t, 0.25, 1.0)))
            fstop = lerp(2.0, 4.0, smooth(seg(t, 0.3, 1.0)))
        else:
            # start on the hand-over pose, pull straight back off the screen, then rise and arc left to a wide, calm frame
            pa = S + n * self.d_end
            p1 = S + n * 0.32
            p2 = Vector((-0.12, -0.62, env.DESK_Z + 0.40))
            p3 = Vector((-0.22, -0.78, env.DESK_Z + 0.42))
            tt = t ** 0.85  # move off the screen a little sooner, settle longer
            u = ease_in_out(tt, 2.0)
            pos = bezier(pa, p1, p2, p3, u)
            k_look = smooth(seg(t, 0.15, 0.85))
            end_look = Vector((0.02, 0.20, env.DESK_Z + 0.26))  # aim above the laptop: it sits low, the window bokeh above leaves title room
            look = S.lerp(end_look, k_look)
            lens = lerp(END_LENS, 44.0, smooth(seg(t, 0.0, 0.8)))
            fstop = lerp(4.0, 2.0, smooth(seg(t, 0.0, 0.8)))
        return pos, look, lens, fstop


def setup_camera(coll):
    cam_d = bpy.data.cameras.new("cam")
    cam_d.sensor_fit = "AUTO"
    cam_d.sensor_width = 36
    cam_d.dof.use_dof = False  # depth of field is done in post.py from the depth pass
    cam_d.clip_start = 0.01
    cam = bpy.data.objects.new("cam", cam_d)
    coll.objects.link(cam)
    bpy.context.scene.camera = cam
    cam.rotation_mode = "QUATERNION"
    return cam


def key_camera(cam, rig, shot, n_frames):
    poses = {}
    for f in range(-2, n_frames + 2):
        ff = clamp(f, 0, n_frames - 1)
        pos, look, lens, fstop = rig.pose(shot, ff, n_frames)
        if f < 0 or f > n_frames - 1:  # extrapolate one step so motion blur at the first/last frame isn't zero
            p_a, l_a, _, _ = rig.pose(shot, ff + (1 if f < 0 else -1), n_frames)
            pos = pos + (pos - p_a) * abs(f - ff)
            look = look + (look - l_a) * abs(f - ff)
        cam.location = pos
        cam.rotation_quaternion = (look - pos).to_track_quat("-Z", "Y")
        cam.data.lens = lens
        cam.keyframe_insert("location", frame=f)
        cam.keyframe_insert("rotation_quaternion", frame=f)
        cam.data.keyframe_insert("lens", frame=f)
        poses[f] = (pos, look, lens, fstop)
    from util import set_interp
    set_interp(cam, "LINEAR")
    set_interp(cam.data, "LINEAR")
    return poses


def key_steam(props, n_frames, offset):
    st = props["steam"]
    nz = st["noise"]
    for f in (0, n_frames):
        tt = (f + offset) / FPS
        nz.inputs["W"].default_value = tt * 0.35
        nz.inputs["W"].keyframe_insert("default_value", frame=f)
        st["mapping"].inputs["Location"].default_value = (0, -tt * 0.32, 0)
        st["mapping"].inputs["Location"].keyframe_insert("default_value", frame=f)
    from util import set_interp
    set_interp(nz.id_data, "LINEAR")


def corners_px(sc, cam, lap):
    out = []
    for p in env.screen_corners_world(lap):
        v = world_to_camera_view(sc, cam, p)
        out.append([round(v.x * W, 2), round((1 - v.y) * H, 2)])
    return out


def build(a):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    n_frames = FRAMES[a.shot]
    setup_render(a, n_frames)
    coll = bpy.context.scene.collection
    env.build_room(coll, cam_hint=(0.2, -0.5, env.DESK_Z + 0.25))
    props = env.build_props(coll)
    lap = env.build_laptop(coll, LID_ANGLE)
    lap["backlight"].node_tree.nodes["Emission"].inputs["Strength"].default_value = 0.55
    setup_lights(coll)
    aux = setup_compositor(a)
    for ob in bpy.data.objects:  # only the lamp and the screen cast shadows (cost on this CPU)
        if ob.type == "LIGHT" and ob.name not in ("lamp_spot", "screen_light"):
            ob.data.use_shadow = False
    bpy.context.view_layer.update()
    cam = setup_camera(coll)
    rig = Rig(lap)
    print("SCREEN", tuple(round(x, 4) for x in rig.S), tuple(round(x, 3) for x in rig.n), "d_end", round(rig.d_end, 4), flush=True)
    poses = key_camera(cam, rig, a.shot, n_frames)
    key_steam(props, n_frames, offset=0 if a.shot == "open" else 400)
    if a.debugcam:
        v = [float(x) for x in a.debugcam.split(",")]
        cam.animation_data_clear()
        cam.data.animation_data_clear()
        cam.location = v[0:3]
        cam.rotation_quaternion = (Vector(v[3:6]) - Vector(v[0:3])).to_track_quat("-Z", "Y")
        cam.data.lens = v[6] if len(v) > 6 else 35
        poses = {f: (Vector(v[0:3]), Vector(v[3:6]), cam.data.lens, 2.0) for f in range(n_frames)}
    return dict(lap=lap, cam=cam, rig=rig, poses=poses, aux=aux, n_frames=n_frames)


def main():
    a = parse_args()
    t0 = time.time()
    B = build(a)
    print(f"BUILD_SECONDS {time.time() - t0:.1f}", flush=True)
    if a.save:
        bpy.ops.wm.save_as_mainfile(filepath=a.save)
    sc = bpy.context.scene
    n_frames = B["n_frames"]
    frames = [int(x) for x in a.frames.split(",") if x != ""] if a.frames else []
    if a.range:
        frames = list(range(a.range[0], a.range[1] + 1, a.step))
    tag = a.tag
    d_green = os.path.join(a.out, f"{a.shot}_green{tag}")
    d_test = os.path.join(a.out, f"{a.shot}_test{tag}")
    d_corn = os.path.join(a.out, f"{a.shot}_corners{tag}")
    d_raw = os.path.join(a.out, "raw", f"{a.shot}{tag}")
    for d in (d_green, d_test, d_corn, d_raw):
        os.makedirs(d, exist_ok=True)
    import post
    card = post.load_card(os.path.join(a.out, "testcard.png"))
    cam = B["cam"]
    times = []
    for f in frames:
        outs = [os.path.join(d_green, f"f{f:04d}.png"), os.path.join(d_test, f"f{f:04d}.png"), os.path.join(d_corn, f"f{f:04d}.json")]
        if not a.force and all(os.path.exists(p) for p in outs):
            continue
        sc.frame_set(f)
        bpy.context.view_layer.update()
        corners = corners_px(sc, cam, B["lap"])
        aux = B["aux"]
        aux.directory = d_raw + "/"
        aux.file_name = f"f{f:04d}_"
        beauty = os.path.join(d_raw, f"f{f:04d}.png")
        sc.render.filepath = beauty if not a.fast else outs[0]
        t = time.time()
        bpy.ops.render.render(write_still=True)
        t_r = time.time() - t
        pos, look, lens, fstop = B["poses"][f]
        if not a.fast:
            fwd = cam.matrix_world.to_3x3() @ Vector((0, 0, -1))
            focus_d = max(0.03, (B["rig"].S - cam.matrix_world.translation).dot(fwd))
            post.process(beauty, d_raw, f"f{f:04d}_", outs[0], outs[1], card, focus_d, fstop, lens, f + (0 if a.shot == "open" else 1000), corners=corners)
        with open(outs[2], "w") as fh:
            json.dump(corners, fh)
        times.append(time.time() - t)
        print(f"FRAME {a.shot} {f} {times[-1]:.1f}s (render {t_r:.1f}s)", flush=True)
    if times:
        print("RENDER_TIMES", " ".join(f"{x:.1f}" for x in times), flush=True)


if __name__ == "__main__":
    main()
