"""Step 2: an evening living room built around the TV in one of the original photos (Cycles).

The camera is the pose solved by prep.py, so the rendered screen lands on the original screen quad (post.py then warps the
last pixel or two and drops the ORIGINAL screen pixels in). The screen itself is an emission plane textured with the
original screen (unwarped), so the light it throws on the console, floor and wall has the right colour and brightness.

  xvfb-run -a -s "-screen 0 1280x720x24" python3 scene.py -- --prep <dir> --out <render.png> [--res 50] [--samples 32]

Room: warm-grey plaster wall, white skirting, oak plank floor, a wall-hung walnut console with a fluted front, a linen book
stack and a stoneware vase on it, a linen-shade table lamp off to the right, a soft LED bias light behind the TV.
No text, brands, posters or artwork anywhere.
"""
import argparse
import json
import math
import os
import sys

import bpy  # noqa: I001  (bpy first: it makes bmesh importable)
import bmesh
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

HC = 1.15  # screen centre height (m)
SCREEN_Y = -0.066  # screen face, wall is y=0, room is y<0
BEZEL = 0.008
CONSOLE = dict(x0=-0.95, x1=0.95, z0=0.31, z1=0.55, depth=0.38)
SKIRT_H = 0.09


def parse():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser()
    p.add_argument("--prep", required=True)
    p.add_argument("--out", required=True)
    p.add_argument("--res", type=int, default=100)
    p.add_argument("--samples", type=int, default=64)
    p.add_argument("--screen", type=float, default=1.25, help="screen emission strength")
    p.add_argument("--lamp", type=float, default=22.0, help="lamp power (W)")
    p.add_argument("--bias", type=float, default=24.0, help="bias light power (W)")
    p.add_argument("--exposure", type=float, default=0.0)
    p.add_argument("--save", default="")
    return p.parse_args(argv)


# ---------------------------------------------------------------- helpers
def node(nodes, kind, loc=(0, 0), **inputs):
    n = nodes.new(kind)
    n.location = loc
    for k, v in inputs.items():
        if k in n.inputs:
            n.inputs[k].default_value = v
        else:
            setattr(n, k, v)
    return n


def mat(name, color, rough=0.5, metal=0.0, **kw):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    names = {"coat": "Coat Weight", "coat_rough": "Coat Roughness", "sheen": "Sheen Weight", "spec": "Specular IOR Level", "sss": "Subsurface Weight"}
    for k, v in kw.items():
        b.inputs[names[k]].default_value = v
    return m


def tex_vary(m, scale, amount, bump=0.0, bump_scale=None, coords="Object"):
    """Low-frequency colour variation (nothing is perfectly even) and an optional fine bump."""
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    base = tuple(b.inputs["Base Color"].default_value)
    tc = node(nodes, "ShaderNodeTexCoord", (-1000, 0))
    nz = node(nodes, "ShaderNodeTexNoise", (-800, 0), Scale=scale, Detail=3.0, Roughness=0.55)
    links.new(tc.outputs[coords], nz.inputs["Vector"])
    ramp = node(nodes, "ShaderNodeValToRGB", (-550, 0))
    ramp.color_ramp.elements[0].position = 0.3
    ramp.color_ramp.elements[0].color = tuple(c * (1 - amount) for c in base[:3]) + (1,)
    ramp.color_ramp.elements[1].position = 0.7
    ramp.color_ramp.elements[1].color = tuple(min(1, c * (1 + amount)) for c in base[:3]) + (1,)
    links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    if bump:
        fz = node(nodes, "ShaderNodeTexNoise", (-800, -300), Scale=bump_scale, Detail=6.0, Roughness=0.6)
        links.new(tc.outputs[coords], fz.inputs["Vector"])
        bp = node(nodes, "ShaderNodeBump", (-300, -300), Strength=bump, Distance=0.002)
        links.new(fz.outputs["Fac"], bp.inputs["Height"])
        links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m


def link(ob):
    bpy.context.scene.collection.objects.link(ob)
    return ob


def box(name, size, loc, m=None, bevel=0.002, segs=2):
    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me))
    ob.location = loc
    if m:
        ob.data.materials.append(m)
    if bevel:
        bv = ob.modifiers.new("bevel", "BEVEL")
        bv.width, bv.segments, bv.limit_method = bevel, segs, "ANGLE"
        bv.harden_normals = False
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


def lathe(name, prof, m, loc, segs=64, cap=True):
    """Revolve [(r, z), ...] around Z."""
    bm = bmesh.new()
    rings = []
    for r, z in prof:
        ring = [bm.verts.new((r * math.cos(2 * math.pi * i / segs), r * math.sin(2 * math.pi * i / segs), z)) for i in range(segs)]
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            bm.faces.new((a[i], a[(i + 1) % segs], b[(i + 1) % segs], b[i]))
    if cap:
        bm.faces.new(list(reversed(rings[0])))
    me = bpy.data.meshes.new(name)
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new(name, me))
    ob.location = loc
    ob.data.materials.append(m)
    for p in ob.data.polygons:
        p.use_smooth = True
    return ob


# ---------------------------------------------------------------- materials
def m_wall():
    m = mat("plaster", (0.36, 0.33, 0.30), 0.92)
    return tex_vary(m, 1.6, 0.06, bump=0.035, bump_scale=140.0)


def m_oak():
    m = bpy.data.materials.new("oak_floor")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    tc = node(nodes, "ShaderNodeTexCoord", (-1600, 0))
    mp = node(nodes, "ShaderNodeMapping", (-1400, 0))
    mp.inputs["Rotation"].default_value = (0, 0, math.radians(90))  # planks run towards the TV wall
    links.new(tc.outputs["Object"], mp.inputs["Vector"])
    br = node(nodes, "ShaderNodeTexBrick", (-1100, 200), offset=0.37, offset_frequency=1, squash=1.0, squash_frequency=1)
    br.inputs["Color1"].default_value = (0.30, 0.17, 0.085, 1)
    br.inputs["Color2"].default_value = (0.40, 0.25, 0.13, 1)
    br.inputs["Mortar"].default_value = (0.08, 0.045, 0.025, 1)
    br.inputs["Scale"].default_value = 1.0
    br.inputs["Mortar Size"].default_value = 0.0018
    br.inputs["Mortar Smooth"].default_value = 0.4
    br.inputs["Bias"].default_value = 0.0
    br.inputs["Brick Width"].default_value = 1.35
    br.inputs["Row Height"].default_value = 0.19
    links.new(mp.outputs["Vector"], br.inputs["Vector"])
    # grain: stretched noise along the plank
    gm = node(nodes, "ShaderNodeMapping", (-1100, -200))
    gm.inputs["Scale"].default_value = (1.0, 40.0, 1.0)
    links.new(tc.outputs["Object"], gm.inputs["Vector"])
    gr = node(nodes, "ShaderNodeTexNoise", (-900, -200), Scale=6.0, Detail=8.0, Roughness=0.65, Distortion=1.5)
    links.new(gm.outputs["Vector"], gr.inputs["Vector"])
    mix = node(nodes, "ShaderNodeMix", (-600, 100))
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    links.new(gr.outputs["Fac"], mix.inputs["Factor"])
    links.new(br.outputs["Color"], mix.inputs["A"])
    mix.inputs["B"].default_value = (0.78, 0.72, 0.66, 1)
    links.new(mix.outputs["Result"], b.inputs["Base Color"])
    rr = node(nodes, "ShaderNodeMapRange", (-500, -250))
    rr.inputs["To Min"].default_value = 0.30
    rr.inputs["To Max"].default_value = 0.48
    links.new(gr.outputs["Fac"], rr.inputs["Value"])
    links.new(rr.outputs["Result"], b.inputs["Roughness"])
    bp = node(nodes, "ShaderNodeBump", (-300, -400), Strength=0.25, Distance=0.0015)
    links.new(br.outputs["Fac"], bp.inputs["Height"])
    links.new(bp.outputs["Normal"], b.inputs["Normal"])
    b.inputs["Coat Weight"].default_value = 0.25
    b.inputs["Coat Roughness"].default_value = 0.3
    return m


def m_walnut():
    m = bpy.data.materials.new("walnut")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    tc = node(nodes, "ShaderNodeTexCoord", (-1400, 0))
    mp = node(nodes, "ShaderNodeMapping", (-1200, 0))
    mp.inputs["Scale"].default_value = (2.0, 2.0, 30.0)  # vertical grain on the flutes
    links.new(tc.outputs["Generated"], mp.inputs["Vector"])
    wave = node(nodes, "ShaderNodeTexWave", (-900, 0), Scale=3.0, Distortion=7.0, Detail=4.0)
    wave.wave_type = "BANDS"
    wave.bands_direction = "Z"
    links.new(mp.outputs["Vector"], wave.inputs["Vector"])
    nz = node(nodes, "ShaderNodeTexNoise", (-900, 250), Scale=4.0, Detail=4.0)
    links.new(tc.outputs["Object"], nz.inputs["Vector"])
    mix = node(nodes, "ShaderNodeMix", (-650, 0))
    mix.data_type = "FLOAT"
    mix.inputs["Factor"].default_value = 0.4
    links.new(wave.outputs["Fac"], mix.inputs["A"])
    links.new(nz.outputs["Fac"], mix.inputs["B"])
    ramp = node(nodes, "ShaderNodeValToRGB", (-450, 0))
    ramp.color_ramp.elements[0].position = 0.2
    ramp.color_ramp.elements[0].color = (0.07, 0.035, 0.018, 1)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.19, 0.10, 0.05, 1)
    links.new(mix.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.42
    b.inputs["Coat Weight"].default_value = 0.15
    b.inputs["Coat Roughness"].default_value = 0.25
    return m


def m_shade():
    """Linen lamp shade: lets warm light through and glows from inside."""
    m = bpy.data.materials.new("linen_shade")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    out = nodes["Material Output"]
    b = nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (0.75, 0.68, 0.58, 1)
    b.inputs["Roughness"].default_value = 0.95
    tr = node(nodes, "ShaderNodeBsdfTranslucent", (0, -250))
    tr.inputs["Color"].default_value = (0.95, 0.80, 0.60, 1)
    mx = node(nodes, "ShaderNodeMixShader", (300, 0))
    mx.inputs["Fac"].default_value = 0.55
    links.new(b.outputs[0], mx.inputs[1])
    links.new(tr.outputs[0], mx.inputs[2])
    links.new(mx.outputs[0], out.inputs["Surface"])
    return m


def m_screen(img_path, strength):
    m = bpy.data.materials.new("screen")
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.remove(nodes["Principled BSDF"])
    tex = node(nodes, "ShaderNodeTexImage", (-500, 0))
    tex.image = bpy.data.images.load(img_path)
    tex.image.colorspace_settings.name = "sRGB"
    tex.extension = "EXTEND"
    tc = node(nodes, "ShaderNodeTexCoord", (-700, 0))
    links.new(tc.outputs["UV"], tex.inputs["Vector"])
    e = node(nodes, "ShaderNodeEmission", (-200, 0))
    e.inputs["Strength"].default_value = strength
    links.new(tex.outputs["Color"], e.inputs["Color"])
    links.new(e.outputs[0], nodes["Material Output"].inputs["Surface"])
    return m


def m_emit(name, color, strength):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nodes, links = m.node_tree.nodes, m.node_tree.links
    nodes.remove(nodes["Principled BSDF"])
    e = node(nodes, "ShaderNodeEmission", (0, 0))
    e.inputs["Color"].default_value = (*color, 1)
    e.inputs["Strength"].default_value = strength
    links.new(e.outputs[0], nodes["Material Output"].inputs["Surface"])
    return m


# ---------------------------------------------------------------- build
def build_room():
    wall = m_wall()
    # a closed room so light bounces like a real one (TV wall y=0, camera side y=-4.6)
    X0, X1, Y0, ZC = -2.3, 2.5, -4.6, 2.9
    box("wall_tv", (X1 - X0, 0.1, ZC), ((X0 + X1) / 2, 0.05, ZC / 2), wall, bevel=0)
    box("wall_back", (X1 - X0, 0.1, ZC), ((X0 + X1) / 2, Y0 - 0.05, ZC / 2), wall, bevel=0)
    box("wall_l", (0.1, -Y0, ZC), (X0 - 0.05, Y0 / 2, ZC / 2), wall, bevel=0)
    box("wall_r", (0.1, -Y0, ZC), (X1 + 0.05, Y0 / 2, ZC / 2), wall, bevel=0)
    box("ceiling", (X1 - X0, -Y0, 0.1), ((X0 + X1) / 2, Y0 / 2, ZC + 0.05), mat("ceiling", (0.55, 0.53, 0.5), 0.95), bevel=0)
    fl = box("floor", (X1 - X0, -Y0, 0.1), ((X0 + X1) / 2, Y0 / 2, -0.05), m_oak(), bevel=0)
    fl.data.materials[0] = bpy.data.materials["oak_floor"]
    # skirting: painted, with a softened top edge
    paint = tex_vary(mat("skirting_paint", (0.62, 0.60, 0.56), 0.55), 3.0, 0.03)
    box("skirting", (X1 - X0, 0.016, SKIRT_H), ((X0 + X1) / 2, -0.008, SKIRT_H / 2), paint, bevel=0.004, segs=3)
    box("skirting_l", (0.016, -Y0, SKIRT_H), (X0 + 0.008, Y0 / 2, SKIRT_H / 2), paint, bevel=0.004, segs=3)
    box("skirting_r", (0.016, -Y0, SKIRT_H), (X1 - 0.008, Y0 / 2, SKIRT_H / 2), paint, bevel=0.004, segs=3)
    # a large soft rug under the camera side (just the near floor, muted oatmeal)
    rug = tex_vary(mat("rug", (0.32, 0.29, 0.25), 1.0, sheen=0.6), 30.0, 0.12, bump=0.3, bump_scale=400.0)
    box("rug", (2.4, 1.7, 0.012), (-0.2, -1.75, 0.006), rug, bevel=0.005)


def build_console():
    c = CONSOLE
    w, d, h = c["x1"] - c["x0"], c["depth"], c["z1"] - c["z0"]
    cx = (c["x0"] + c["x1"]) / 2
    wal = m_walnut()
    top_t = 0.025
    box("console_top", (w, d, top_t), (cx, -d / 2 - 0.004, c["z1"] - top_t / 2), wal, bevel=0.003, segs=3)
    box("console_bottom", (w, d, top_t), (cx, -d / 2 - 0.004, c["z0"] + top_t / 2), wal, bevel=0.003, segs=3)
    box("console_side_l", (0.025, d, h), (c["x0"] + 0.0125, -d / 2 - 0.004, c["z0"] + h / 2), wal, bevel=0.003, segs=3)
    box("console_side_r", (0.025, d, h), (c["x1"] - 0.0125, -d / 2 - 0.004, c["z0"] + h / 2), wal, bevel=0.003, segs=3)
    # fluted front: half-round slats
    slat_w = 0.028
    n = int((w - 0.05) / slat_w)
    bm = bmesh.new()
    seg = 10
    for i in range(n):
        x = c["x0"] + 0.025 + slat_w * (i + 0.5)
        ring_lo, ring_hi = [], []
        for k in range(seg + 1):
            a = math.pi * k / seg
            px = x - math.cos(a) * slat_w / 2 * 0.96
            py = -d - 0.004 + 0.012 - math.sin(a) * 0.009
            ring_lo.append(bm.verts.new((px, py, c["z0"] + top_t)))
            ring_hi.append(bm.verts.new((px, py, c["z1"] - top_t)))
        for k in range(seg):
            bm.faces.new((ring_lo[k], ring_lo[k + 1], ring_hi[k + 1], ring_hi[k]))
    me = bpy.data.meshes.new("flutes")
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new("flutes", me))
    ob.data.materials.append(wal)
    for p in ob.data.polygons:
        p.use_smooth = True
    # dark back panel behind the flutes (the gaps read as shadow lines)
    box("console_back", (w - 0.05, 0.01, h - 2 * top_t), (cx, -d + 0.02, c["z0"] + h / 2), mat("console_inner", (0.03, 0.02, 0.015), 0.8), bevel=0)
    # a faint warm LED strip under the floating console, washing the skirting and floor
    glow = m_emit("under_led", (1.0, 0.72, 0.45), 1.0)
    glow.node_tree.nodes["Emission"].inputs["Strength"].default_value = 2.0
    box("under_led", (w - 0.12, 0.012, 0.004), (cx, -0.06, c["z0"] - 0.003), glow, bevel=0)
    return c["z1"]


def build_props(top):
    # two linen-bound books, no titles, slightly misaligned
    for i, (sx, sy, sz, col, rot, dx) in enumerate([(0.26, 0.19, 0.032, (0.36, 0.34, 0.29), 4.0, 0.0), (0.23, 0.165, 0.026, (0.13, 0.16, 0.14), -3.0, 0.012)]):
        z = top + 0.032 * i + sz / 2
        bk = box(f"book{i}", (sx, sy, sz), (-0.58 + dx, -0.22, z), tex_vary(mat(f"cloth{i}", col, 0.9, sheen=0.3), 40.0, 0.06), bevel=0.003, segs=2)
        bk.rotation_euler.z = math.radians(rot)
        pages = box(f"pages{i}", (sx - 0.01, sy - 0.006, sz - 0.006), (-0.58 + dx + 0.003, -0.22 - 0.004, z), mat(f"pages{i}", (0.62, 0.58, 0.5), 0.85), bevel=0.001)
        pages.rotation_euler.z = math.radians(rot)
    # stoneware bud vase (matte speckled sand glaze)
    vase = tex_vary(mat("stoneware", (0.52, 0.47, 0.40), 0.7), 300.0, 0.12, bump=0.08, bump_scale=600.0)
    prof = [(0.0, 0), (0.045, 0.0), (0.06, 0.03), (0.068, 0.07), (0.062, 0.12), (0.042, 0.16), (0.022, 0.19), (0.02, 0.215), (0.024, 0.22), (0.016, 0.22)]
    lathe("vase", prof, vase, (-0.25, -0.2, top), cap=False)
    # a small round ceramic dish
    dish = mat("dish", (0.07, 0.07, 0.07), 0.35)
    lathe("dish", [(0.0, 0), (0.06, 0.0), (0.075, 0.012), (0.08, 0.022), (0.072, 0.022), (0.06, 0.01), (0.0, 0.008)], dish, (0.38, -0.24, top), cap=False)


def build_lamp(top, power):
    """Ceramic table lamp with a linen drum shade on the console's right end."""
    x, y = 0.80, -0.20
    base = mat("lamp_base", (0.045, 0.043, 0.04), 0.28)  # charcoal glaze
    lathe("lamp_base", [(0.0, 0), (0.05, 0.0), (0.08, 0.04), (0.09, 0.09), (0.075, 0.15), (0.03, 0.19), (0.012, 0.2), (0.008, 0.29), (0.0, 0.29)], base, (x, y, top))
    sh = m_shade()
    r0, r1, z0, z1 = 0.16, 0.14, top + 0.24, top + 0.46
    me = bpy.data.meshes.new("shade")
    bm = bmesh.new()
    segs = 64
    lo = [bm.verts.new((r0 * math.cos(2 * math.pi * i / segs), r0 * math.sin(2 * math.pi * i / segs), 0)) for i in range(segs)]
    hi = [bm.verts.new((r1 * math.cos(2 * math.pi * i / segs), r1 * math.sin(2 * math.pi * i / segs), z1 - z0)) for i in range(segs)]
    for i in range(segs):
        bm.faces.new((lo[i], lo[(i + 1) % segs], hi[(i + 1) % segs], hi[i]))
    bm.normal_update()
    bm.to_mesh(me)
    bm.free()
    ob = link(bpy.data.objects.new("shade", me))
    ob.location = (x, y, z0)
    ob.data.materials.append(sh)
    sol = ob.modifiers.new("solid", "SOLIDIFY")
    sol.thickness = 0.003
    for p in ob.data.polygons:
        p.use_smooth = True
    ld = bpy.data.lights.new("bulb", "POINT")
    ld.energy = power
    ld.color = (1.0, 0.66, 0.36)  # about 2700 K
    ld.shadow_soft_size = 0.03
    lo = link(bpy.data.objects.new("bulb", ld))
    lo.location = (x, y, top + 0.33)


def tv(prep, img, strength, bias):
    sw, sh = prep["tv_w"], prep["tv_h"]
    black = mat("tv_black", (0.012, 0.012, 0.013), 0.32, coat=0.3, coat_rough=0.1)
    back = mat("tv_back", (0.02, 0.02, 0.021), 0.6)
    bw, bh = sw + 2 * BEZEL, sh + 2 * BEZEL
    box("tv_body", (bw, 0.024, bh), (0, SCREEN_Y + 0.012 + 0.0006, HC), black, bevel=0.0025, segs=3)
    box("tv_back", (bw - 0.3, 0.03, bh - 0.25), (0, SCREEN_Y + 0.035, HC - 0.03), back, bevel=0.01, segs=3)
    # screen: a plane with UVs 0..1 across the picture
    me = bpy.data.meshes.new("screen")
    verts = [(-sw / 2, SCREEN_Y - 0.0004, HC + sh / 2), (sw / 2, SCREEN_Y - 0.0004, HC + sh / 2), (sw / 2, SCREEN_Y - 0.0004, HC - sh / 2), (-sw / 2, SCREEN_Y - 0.0004, HC - sh / 2)]
    me.from_pydata(verts, [], [(3, 2, 1, 0)])
    uv = me.uv_layers.new(name="UVMap")
    for li, vi in enumerate(me.polygons[0].vertices):
        uv.data[li].uv = [(0, 1), (1, 1), (1, 0), (0, 0)][vi]
    scr = link(bpy.data.objects.new("screen", me))
    scr.data.materials.append(m_screen(img, strength))
    # LED bias light: a soft strip just inside the back's outline, facing the wall
    led = m_emit("bias_led", (1.0, 0.86, 0.70), 1.0)
    w2, h2 = bw - 0.34, bh - 0.29
    area = 2 * (w2 + h2) * 0.012
    led.node_tree.nodes["Emission"].inputs["Strength"].default_value = bias / max(area, 1e-4) / math.pi
    for name, size, loc in [
        ("led_t", (w2, 0.004, 0.012), (0, SCREEN_Y + 0.052, HC - 0.03 + h2 / 2)),
        ("led_b", (w2, 0.004, 0.012), (0, SCREEN_Y + 0.052, HC - 0.03 - h2 / 2)),
        ("led_l", (0.012, 0.004, h2), (-w2 / 2, SCREEN_Y + 0.052, HC - 0.03)),
        ("led_r", (0.012, 0.004, h2), (w2 / 2, SCREEN_Y + 0.052, HC - 0.03)),
    ]:
        box(name, size, loc, led, bevel=0)
    return [Vector(v) for v in verts]


def camera(prep):
    import numpy as np

    R = np.array(prep["R"])
    t = np.array(prep["t"])
    M = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)  # screen frame (x right, y up, z out) -> world
    centre = np.array([0, SCREEN_Y, HC])
    c_obj = -R.T @ t
    loc = M @ c_obj + centre
    rot = M @ R.T @ np.diag([1, -1, -1])
    cd = bpy.data.cameras.new("phone")
    cd.sensor_fit = "HORIZONTAL"
    cd.sensor_width = 36.0
    cd.lens = prep["f"] * 36.0 / prep["W"]
    cd.clip_start = 0.05
    cam = link(bpy.data.objects.new("phone", cd))
    cam.matrix_world = Matrix.Translation(Vector(loc)) @ Matrix(rot.tolist()).to_4x4()
    bpy.context.scene.camera = cam
    print("camera at", loc.round(3))
    return cam


def main():
    a = parse()
    prep = json.load(open(os.path.join(a.prep, "prep.json")))
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = a.samples
    sc.cycles.use_adaptive_sampling = True
    sc.cycles.adaptive_threshold = 0.02
    sc.cycles.use_denoising = True
    sc.cycles.denoiser = "OPENIMAGEDENOISE"
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 4
    sc.cycles.glossy_bounces = 3
    sc.cycles.sample_clamp_indirect = 4.0
    sc.render.resolution_x, sc.render.resolution_y = prep["W"], prep["H"]
    sc.render.resolution_percentage = a.res
    sc.render.film_transparent = False
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_depth = "16"
    vs = sc.view_settings
    vs.view_transform = "AgX"
    vs.look = "None"
    vs.exposure = a.exposure
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (0, 0, 0, 1)
    sc.world = w

    build_room()
    top = build_console()
    build_props(top)
    build_lamp(top, a.lamp)
    corners = tv(prep, os.path.join(a.prep, "screen.png"), a.screen, a.bias)
    cam = camera(prep)
    bpy.context.view_layer.update()
    W, H = prep["W"], prep["H"]
    px = []
    for v in corners:
        p = world_to_camera_view(sc, cam, v)
        px.append([p.x * W, (1 - p.y) * H])
    json.dump({"corners": px}, open(os.path.splitext(a.out)[0] + ".json", "w"))
    print("rendered quad", [[round(x, 1) for x in q] for q in px], "original", prep["quad"])
    if a.save:
        bpy.ops.wm.save_as_mainfile(filepath=a.save)
    sc.render.filepath = a.out
    bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    main()
