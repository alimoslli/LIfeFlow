"""Behind-the-scenes material for the bookends (cheap: Workbench and a low-sample EEVEE pass, no post).

  xvfb-run -a -s "-screen 0 1280x720x24" python3 blender/makingof.py -- passes --frames 0,60,100
      per frame: 01 wireframe, 02 clay, 03 lighting only (white materials under the real lights); the depth, final and
      green|test panels are made from the main render's files by tools/makingof_panels.py
  xvfb-run -a -s "-screen 0 1280x720x24" python3 blender/makingof.py -- turntable [--frames-n 120]
      a Workbench clay orbit around the desk (room walls hidden so the build reads clearly)
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bookends  # noqa: E402
import env  # noqa: E402

OUT = os.path.join(bookends.DEFAULT_OUT, "making-of")


def workbench(mode):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.render.use_motion_blur = False
    sc.render.image_settings.color_depth = "8"
    sh = sc.display.shading
    sc.display.render_aa = "8"
    sh.type = "WIREFRAME" if mode == "wire" else "SOLID"
    sh.light = "STUDIO"
    sh.color_type = "SINGLE"
    sh.single_color = (0.72, 0.70, 0.67)
    sh.show_cavity = mode == "clay"
    sh.cavity_type = "WORLD"
    sh.show_shadows = mode == "clay"
    sh.shadow_intensity = 0.35
    sh.show_object_outline = False
    sh.background_type = "VIEWPORT" if hasattr(sh, "background_type") else None
    sc.view_settings.view_transform = "Standard"
    sc.view_settings.look = "None"
    if mode == "wire":
        # Workbench's own wireframe mode renders empty here, so: solid shading of thin wire tubes (a Wireframe modifier)
        sh.type = "SOLID"
        sh.light = "FLAT"
        sh.single_color = (0.35, 0.78, 1.0)
        for ob in bpy.data.objects:
            if ob.type in ("MESH", "CURVE") and ob.name not in ("sky", "buildings") and not ob.name.startswith(("city_lights", "street_lights")):
                if ob.type == "CURVE":
                    continue
                m = ob.modifiers.new("wire", "WIREFRAME")
                m.thickness = 0.0006 if ob.dimensions.length < 0.5 else 0.002
                m.use_relative_offset = False
                m.use_even_offset = False
            elif ob.type == "MESH":
                ob.hide_render = True
    # Workbench renders against the world colour
    sc.world.color = (0.035, 0.038, 0.045)


def lighting_only():
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_EEVEE"
    sc.eevee.taa_render_samples = 12
    sc.render.use_motion_blur = False
    sc.render.image_settings.color_depth = "8"
    m = bpy.data.materials.new("white_clay")
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.8, 0.8, 0.8, 1)
    b.inputs["Roughness"].default_value = 0.6
    sc.view_layers[0].material_override = m
    sc.eevee.use_shadows = True


def render_to(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print("WROTE", path, flush=True)


def passes(frames, only=""):
    ns = argparse.Namespace(shot="open", res=100, samples=12, fast=True, debugcam="")
    os.makedirs(OUT, exist_ok=True)
    for step, (label, setup) in enumerate((("wireframe", lambda: workbench("wire")), ("clay", lambda: workbench("clay")), ("lighting", lighting_only)), start=1):
        if only and label not in only.split(","):
            continue
        bookends.build(ns)
        setup()
        sc = bpy.context.scene
        sc.compositing_node_group = None
        for f in frames:
            sc.frame_set(f)
            render_to(os.path.join(OUT, f"breakdown_f{f:04d}_{step:02d}_{label}.png"))


def turntable(n):
    ns = argparse.Namespace(shot="open", res=100, samples=8, fast=True, debugcam="")
    B = bookends.build(ns)
    workbench("clay")
    bpy.context.scene.compositing_node_group = None
    for name in ("back_wall", "left_wall", "floor", "sky", "buildings", "glass") + tuple(f"city_lights_{i}" for i in range(5)) + tuple(f"street_lights_{i}" for i in range(3)) \
            + tuple(o.name for o in bpy.data.objects if o.name.startswith(("reveal", "sill", "mullion", "transom", "steam"))):
        ob = bpy.data.objects.get(name)
        if ob:
            ob.hide_render = True
    cam = B["cam"]
    cam.animation_data_clear()
    cam.data.animation_data_clear()
    cam.data.lens = 32
    centre = Vector((0.0, 0.22, env.DESK_Z + 0.10))
    sc = bpy.context.scene
    d = os.path.join(OUT, "turntable")
    os.makedirs(d, exist_ok=True)
    for f in range(n):
        a = math.radians(-90 + 360 * f / n)  # starts in front of the desk
        pos = centre + Vector((2.05 * math.cos(a), 2.05 * math.sin(a), 0.85))
        cam.location = pos
        cam.rotation_quaternion = (centre - pos).to_track_quat("-Z", "Y")
        render_to(os.path.join(d, f"t{f:04d}.png"))


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("what", choices=["passes", "turntable"])
    p.add_argument("--frames", default="0,60,100")
    p.add_argument("--frames-n", type=int, default=120)
    p.add_argument("--only", default="", help="passes: comma list of wireframe,clay,lighting")
    a = p.parse_args(argv)
    if a.what == "passes":
        passes([int(x) for x in a.frames.split(",")], a.only)
    else:
        turntable(a.frames_n)


if __name__ == "__main__":
    main()
