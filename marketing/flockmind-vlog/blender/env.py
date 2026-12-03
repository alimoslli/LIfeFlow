"""The night desk for the Flockmind vlog bookends: room, window with city bokeh, props and an original aluminium laptop.

Started from marketing/flockmind-3d/blender/env.py (room and laptop), with the character dropped and these changes:
- the laptop's display is a pure emission panel that renders black in the beauty pass and writes two shader AOVs
  (screen_uv = (u, v, coverage)), so the post step can lay down an exact #00ff00 key or a test card;
- the screen's light on the desk is a neutral, slightly cool area light (the recording's real colour comes in the edit);
- the keyboard is dark with a soft, neutral backlight through the key gaps; speaker grilles, rubber feet;
- a snake plant instead of the blobby leaves, a speckled stoneware mug, softer steam, a desk mat.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Vector

from util import add_mod, box, cylinder, lathe, link, mesh_obj, new_mat, node, principled, rounded_slab, bump_noise, subsurf, uv_sphere

DESK_Z = 0.74
SCREEN_W, SCREEN_H = 0.2864, 0.1790  # 16:10 active area
SCREEN_Y_BOTTOM = -0.0150  # bottom edge of the picture in the lid's frame (near the hinge)
AOV_UV = "screen_uv"


# ---------------------------------------------------------------- materials
def wood_material():
    m, nodes, links, b = new_mat("walnut")
    tc = node(nodes, "ShaderNodeTexCoord", (-1400, 0))
    mp = node(nodes, "ShaderNodeMapping", (-1200, 0))
    mp.inputs["Scale"].default_value = (1.0, 14.0, 1.0)  # long grain along X
    links.new(tc.outputs["Object"], mp.inputs["Vector"])
    nz = node(nodes, "ShaderNodeTexNoise", (-1000, 200), Scale=3.0, Detail=6.0, Roughness=0.6)
    links.new(mp.outputs["Vector"], nz.inputs["Vector"])
    wave = node(nodes, "ShaderNodeTexWave", (-800, 0), Scale=6.0, Distortion=9.0, Detail=4.0)
    wave.wave_type = "BANDS"
    wave.bands_direction = "Y"
    links.new(mp.outputs["Vector"], wave.inputs["Vector"])
    mix = node(nodes, "ShaderNodeMix", (-600, 0))
    mix.data_type = "FLOAT"
    mix.inputs["Factor"].default_value = 0.35
    links.new(wave.outputs["Fac"], mix.inputs["A"])
    links.new(nz.outputs["Fac"], mix.inputs["B"])
    ramp = node(nodes, "ShaderNodeValToRGB", (-400, 0))
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = (0.075, 0.036, 0.018, 1)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.23, 0.12, 0.058, 1)
    links.new(mix.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    rr = node(nodes, "ShaderNodeMapRange", (-400, -250))
    rr.inputs["To Min"].default_value = 0.36
    rr.inputs["To Max"].default_value = 0.52
    links.new(mix.outputs["Result"], rr.inputs["Value"])
    links.new(rr.outputs["Result"], b.inputs["Roughness"])
    bp = node(nodes, "ShaderNodeBump", (-200, -400), Strength=0.06, Distance=0.002)
    links.new(mix.outputs["Result"], bp.inputs["Height"])
    links.new(bp.outputs["Normal"], b.inputs["Normal"])
    b.inputs["Coat Weight"].default_value = 0.2
    b.inputs["Coat Roughness"].default_value = 0.22
    return m


def aluminium(name="aluminium", color=(0.70, 0.705, 0.72), rough=0.34, grille=False):
    """Bead-blasted aluminium: metallic, fine grain, slightly varied roughness. grille=True punches speaker dot fields into it."""
    m = principled(name, color, rough, 1.0, aniso=0.15)
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    tc = node(nodes, "ShaderNodeTexCoord", (-1300, 0))
    nz = node(nodes, "ShaderNodeTexNoise", (-1000, 200), Scale=2400.0, Detail=3.0)
    links.new(tc.outputs["Object"], nz.inputs["Vector"])
    bp = node(nodes, "ShaderNodeBump", (-300, -300), Strength=0.02, Distance=0.0002)
    links.new(nz.outputs["Fac"], bp.inputs["Height"])
    links.new(bp.outputs["Normal"], b.inputs["Normal"])
    big = node(nodes, "ShaderNodeTexNoise", (-1000, -100), Scale=18.0, Detail=2.0)
    links.new(tc.outputs["Object"], big.inputs["Vector"])
    rr = node(nodes, "ShaderNodeMapRange", (-700, -100))
    rr.inputs["To Min"].default_value = rough - 0.04
    rr.inputs["To Max"].default_value = rough + 0.05
    links.new(big.outputs["Fac"], rr.inputs["Value"])
    links.new(rr.outputs["Result"], b.inputs["Roughness"])
    if grille:
        # two strips of tiny holes either side of the keyboard (object space of the base: x across, y front-to-back)
        sep = node(nodes, "ShaderNodeSeparateXYZ", (-1100, -500))
        links.new(tc.outputs["Object"], sep.inputs[0])
        ax = node(nodes, "ShaderNodeMath", (-900, -500), operation="ABSOLUTE")
        links.new(sep.outputs["X"], ax.inputs[0])
        cmb = node(nodes, "ShaderNodeCombineXYZ", (-800, -600))
        links.new(ax.outputs[0], cmb.inputs["X"])
        links.new(sep.outputs["Y"], cmb.inputs["Y"])
        sc = node(nodes, "ShaderNodeVectorMath", (-700, -600), operation="SCALE")
        sc.inputs["Scale"].default_value = 1 / 0.0013
        links.new(cmb.outputs[0], sc.inputs[0])
        fr = node(nodes, "ShaderNodeVectorMath", (-600, -600), operation="FRACTION")
        links.new(sc.outputs[0], fr.inputs[0])
        sub = node(nodes, "ShaderNodeVectorMath", (-500, -600), operation="SUBTRACT")
        sub.inputs[1].default_value = (0.5, 0.5, 0.0)
        links.new(fr.outputs[0], sub.inputs[0])
        sub2 = node(nodes, "ShaderNodeVectorMath", (-450, -700), operation="MULTIPLY")
        sub2.inputs[1].default_value = (1.0, 1.0, 0.0)
        links.new(sub.outputs[0], sub2.inputs[0])
        ln = node(nodes, "ShaderNodeVectorMath", (-400, -600), operation="LENGTH")
        links.new(sub2.outputs[0], ln.inputs[0])
        dot = node(nodes, "ShaderNodeMath", (-300, -600), operation="LESS_THAN")
        dot.inputs[1].default_value = 0.27
        links.new(ln.outputs["Value"], dot.inputs[0])
        # strip: 0.1395 < |x| < 0.1455 and -0.004 < y < 0.084 (base object space, y=0 is the base centre)
        def band(val_sock, lo, hi, pos):
            a = node(nodes, "ShaderNodeMath", pos, operation="GREATER_THAN")
            a.inputs[1].default_value = lo
            links.new(val_sock, a.inputs[0])
            c = node(nodes, "ShaderNodeMath", (pos[0], pos[1] - 80), operation="LESS_THAN")
            c.inputs[1].default_value = hi
            links.new(val_sock, c.inputs[0])
            mm = node(nodes, "ShaderNodeMath", (pos[0] + 100, pos[1]), operation="MULTIPLY")
            links.new(a.outputs[0], mm.inputs[0])
            links.new(c.outputs[0], mm.inputs[1])
            return mm.outputs[0]
        bx = band(ax.outputs[0], 0.1385, 0.1455, (-700, -900))
        by = band(sep.outputs["Y"], -0.010, 0.082, (-700, -1100))
        bz = band(sep.outputs["Z"], 0.0095, 0.02, (-700, -1300))  # top face only
        m1 = node(nodes, "ShaderNodeMath", (-200, -900), operation="MULTIPLY")
        links.new(bx, m1.inputs[0])
        links.new(by, m1.inputs[1])
        m2 = node(nodes, "ShaderNodeMath", (-100, -900), operation="MULTIPLY")
        links.new(m1.outputs[0], m2.inputs[0])
        links.new(bz, m2.inputs[1])
        m3 = node(nodes, "ShaderNodeMath", (0, -900), operation="MULTIPLY")
        links.new(m2.outputs[0], m3.inputs[0])
        links.new(dot.outputs[0], m3.inputs[1])
        mixc = node(nodes, "ShaderNodeMix", (100, -200))
        mixc.data_type = "RGBA"
        mixc.inputs["A"].default_value = (*color, 1)
        mixc.inputs["B"].default_value = (0.01, 0.01, 0.012, 1)
        links.new(m3.outputs[0], mixc.inputs["Factor"])
        links.new(mixc.outputs["Result"], b.inputs["Base Color"])
    return m


def plaster(name, color):
    m = principled(name, color, 0.88)
    bump_noise(m, scale=60.0, strength=0.05, distance=0.003)
    return m


def emission(name, color, strength):
    m, nodes, links, b = new_mat(name)
    nodes.remove(b)
    e = node(nodes, "ShaderNodeEmission", (0, 0))
    e.inputs["Color"].default_value = (*color, 1)
    e.inputs["Strength"].default_value = strength
    links.new(e.outputs[0], nodes["Material Output"].inputs["Surface"])
    return m


# ---------------------------------------------------------------- room
def build_room(coll, cam_hint):
    walnut = wood_material()
    desk = rounded_slab("desk", 1.9, 0.86, 0.035, 0.012, bevel=0.004, mat=walnut, z0=DESK_Z - 0.035, coll=coll)
    desk.location = (0.1, 0.25, 0)
    leg_mat = principled("desk_frame", (0.02, 0.02, 0.022), 0.45, 0.8)
    for x in (-0.82, 1.02):
        box(f"desk_leg_{x}", (0.04, 0.7, 0.70), (x, 0.25, 0.35), leg_mat, bevel=0.004, coll=coll)
    # a felt desk mat under the laptop: grounds it and gives the screen's light a soft surface to land on
    felt = principled("felt", (0.018, 0.019, 0.021), 0.95, sheen=0.25, sheen_rough=0.6)
    bump_noise(felt, scale=900.0, strength=0.08, distance=0.0006)
    mat = rounded_slab("desk_mat", 0.62, 0.36, 0.0025, 0.018, bevel=0.001, mat=felt, z0=DESK_Z, coll=coll)
    mat.location = (0.02, 0.12, 0)
    wall_mat = plaster("wall", (0.085, 0.09, 0.11))
    y_wall = 0.70
    wx0, wx1, wz0, wz1 = -0.62, 0.92, 1.0, 2.35
    bm = bmesh.new()

    def quad(x0, x1, z0, z1):
        vs = [bm.verts.new((x0, y_wall, z0)), bm.verts.new((x1, y_wall, z0)), bm.verts.new((x1, y_wall, z1)), bm.verts.new((x0, y_wall, z1))]
        bm.faces.new(vs)
    quad(-2.5, wx0, 0, 3.2)
    quad(wx1, 3.0, 0, 3.2)
    quad(wx0, wx1, 0, wz0)
    quad(wx0, wx1, wz1, 3.2)
    wall = mesh_obj("back_wall", bm, wall_mat, coll=coll)
    for p in wall.data.polygons:
        p.use_smooth = False
    frame_mat = principled("window_frame", (0.05, 0.05, 0.055), 0.45, 0.6)  # dark metal frames: modern, and they frame the bokeh
    t = 0.12
    box("reveal_l", (0.02, t, wz1 - wz0), (wx0 - 0.01, y_wall + t / 2, (wz0 + wz1) / 2), wall_mat, coll=coll)
    box("reveal_r", (0.02, t, wz1 - wz0), (wx1 + 0.01, y_wall + t / 2, (wz0 + wz1) / 2), wall_mat, coll=coll)
    box("reveal_t", (wx1 - wx0, t, 0.02), ((wx0 + wx1) / 2, y_wall + t / 2, wz1 + 0.01), wall_mat, coll=coll)
    box("sill", (wx1 - wx0 + 0.1, t + 0.06, 0.03), ((wx0 + wx1) / 2, y_wall + t / 2 - 0.03, wz0 - 0.015), principled("sill", (0.5, 0.48, 0.45), 0.5), bevel=0.004, coll=coll)
    fy = y_wall + t - 0.02
    for x in (wx0 + 0.02, (wx0 + wx1) / 2, wx1 - 0.02):
        box(f"mullion_{x:.2f}", (0.035, 0.05, wz1 - wz0), (x, fy, (wz0 + wz1) / 2), frame_mat, bevel=0.004, coll=coll)
    for z in (wz0 + 0.02, wz0 + 0.86, wz1 - 0.02):
        box(f"transom_{z:.2f}", (wx1 - wx0, 0.05, 0.035), ((wx0 + wx1) / 2, fy, z), frame_mat, bevel=0.004, coll=coll)
    glass = principled("window_glass", (0.6, 0.7, 0.8), 0.03, alpha=0.06)
    if hasattr(glass, "surface_render_method"):
        glass.surface_render_method = "BLENDED"
    bm = bmesh.new()
    vs = [bm.verts.new((wx0, fy + 0.01, wz0)), bm.verts.new((wx1, fy + 0.01, wz0)), bm.verts.new((wx1, fy + 0.01, wz1)), bm.verts.new((wx0, fy + 0.01, wz1))]
    bm.faces.new(vs)
    g = mesh_obj("glass", bm, glass, coll=coll)
    g.visible_shadow = False
    box("left_wall", (0.02, 4.0, 3.2), (-1.3, -0.8, 1.6), wall_mat, coll=coll)
    box("floor", (6, 6, 0.02), (0, 0, -0.01), principled("floor", (0.04, 0.03, 0.022), 0.6), coll=coll)
    build_city(coll, y_wall, cam_hint, (wx0, wx1, wz0, wz1))
    return dict(window=(wx0, wx1, wz0, wz1), y_wall=y_wall)


def build_city(coll, y_wall, cam_hint, win):
    """Night city outside: dark sky, building silhouettes and many small lights the lens turns into soft bokeh."""
    wx0, wx1, wz0, wz1 = win
    rnd = random.Random(7)
    sky, nodes, links, b = new_mat("sky")
    nodes.remove(b)
    tc = node(nodes, "ShaderNodeTexCoord", (-800, 0))
    sep = node(nodes, "ShaderNodeSeparateXYZ", (-600, 0))
    links.new(tc.outputs["Object"], sep.inputs[0])
    ramp = node(nodes, "ShaderNodeValToRGB", (-400, 0))
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.045, 0.034, 0.055, 1)  # a little warm haze over the city at the horizon
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (0.004, 0.007, 0.022, 1)
    mr = node(nodes, "ShaderNodeMapRange", (-500, 0))
    mr.inputs["From Min"].default_value = 0.0
    mr.inputs["From Max"].default_value = 30.0
    links.new(sep.outputs["Z"], mr.inputs["Value"])
    links.new(mr.outputs["Result"], ramp.inputs["Fac"])
    e = node(nodes, "ShaderNodeEmission", (-200, 0))
    links.new(ramp.outputs["Color"], e.inputs["Color"])
    e.inputs["Strength"].default_value = 1.0
    links.new(e.outputs[0], nodes["Material Output"].inputs["Surface"])
    bm = bmesh.new()
    vs = [bm.verts.new((-60, 60, -10)), bm.verts.new((60, 60, -10)), bm.verts.new((60, 60, 50)), bm.verts.new((-60, 60, 50))]
    bm.faces.new(vs)
    mesh_obj("sky", bm, sky, coll=coll)
    bld = principled("buildings", (0.006, 0.007, 0.012), 0.8)
    light_mats = [emission(f"citylight_{i}", c, s) for i, (c, s) in enumerate([((1.0, 0.62, 0.30), 3.0), ((1.0, 0.80, 0.55), 2.5), ((0.55, 0.75, 1.0), 2.0), ((1.0, 0.45, 0.25), 2.5), ((0.9, 0.9, 1.0), 1.8)])]
    bm_b = bmesh.new()
    bm_l = [bmesh.new() for _ in light_mats]
    for k in range(40):
        d = rnd.uniform(35, 90)
        x = rnd.uniform(-30, 45)
        w = rnd.uniform(5, 14)
        h = rnd.uniform(6, 40)
        bmesh.ops.create_cube(bm_b, size=1, matrix=Matrix.LocRotScale(Vector((x, y_wall + d, h / 2 - 2)), None, Vector((w, 3, h))))
        for _ in range(int(w * h / 1.6)):
            if rnd.random() < 0.78:
                continue
            lx = x + rnd.uniform(-w / 2 + 0.4, w / 2 - 0.4)
            lz = rnd.uniform(-1.5, h - 2.5)
            sz = rnd.uniform(0.35, 0.7)
            t = bm_l[rnd.randrange(len(bm_l))]
            yy = y_wall + d - 1.52
            vs = [t.verts.new((lx - sz / 2, yy, lz)), t.verts.new((lx + sz / 2, yy, lz)), t.verts.new((lx + sz / 2, yy, lz + sz * 0.7)), t.verts.new((lx - sz / 2, yy, lz + sz * 0.7))]
            t.faces.new(vs)
    mesh_obj("buildings", bm_b, bld, smooth_shade=False, coll=coll)
    for i, t in enumerate(bm_l):
        mesh_obj(f"city_lights_{i}", t, light_mats[i], smooth_shade=False, coll=coll)
    # small lights placed along sight lines through the window from the camera's region, so the lens turns them into bokeh
    bm_s = [bmesh.new() for _ in range(3)]
    cols = [((1.0, 0.42, 0.12), 2.4), ((1.0, 0.66, 0.32), 1.8), ((0.45, 0.62, 1.0), 1.5)]
    for k in range(120):
        cam = Vector(cam_hint) + Vector((rnd.uniform(-0.15, 0.15), rnd.uniform(-0.1, 0.1), rnd.uniform(-0.1, 0.1)))
        through = Vector((rnd.uniform(wx0, wx1), y_wall + 0.1, rnd.uniform(wz0, wz0 + 0.75)))
        d = rnd.uniform(20, 80)
        p = cam + (through - cam).normalized() * d
        p.z = min(p.z, rnd.uniform(-3, 12))
        bmesh.ops.create_icosphere(bm_s[k % 3], subdivisions=1, radius=rnd.uniform(0.06, 0.16) * d / 40, matrix=Matrix.Translation(p))
    for i, (b_, (c, st)) in enumerate(zip(bm_s, cols)):
        mesh_obj(f"street_lights_{i}", b_, emission(f"street{i}", c, st), coll=coll)


# ---------------------------------------------------------------- props
def build_props(coll):
    # Desk lamp: weighted base, two arms, a dome shade aimed at the desk. An original design.
    lamp_mat = principled("lamp_paint", (0.16, 0.22, 0.19), 0.38, 0.0, coat=0.5, coat_rough=0.2)
    brass = principled("brass", (0.80, 0.58, 0.30), 0.26, 1.0)
    base = lathe("lamp_base", [(0.0, 0.0), (0.075, 0.0), (0.078, 0.004), (0.074, 0.014), (0.03, 0.022), (0.012, 0.03), (0.0, 0.031)], mat=lamp_mat, loc=(-0.40, 0.46, DESK_Z))
    subsurf(base, 1)
    p0 = Vector((-0.40, 0.46, DESK_Z + 0.028))
    p1 = Vector((-0.36, 0.40, DESK_Z + 0.36))
    p2 = Vector((-0.26, 0.40, DESK_Z + 0.47))
    for i, (a, b) in enumerate(((p0, p1), (p1, p2))):
        d = b - a
        c = cylinder(f"lamp_arm{i}", 0.0065, d.length, mat=brass, segs=16)
        c.location = (a + b) / 2
        c.rotation_mode = "QUATERNION"
        c.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
    for p in (p1, p2):
        uv_sphere("lamp_joint", 0.013, p, mat=lamp_mat, segs=24, rings=12, coll=coll)
    shade_dir = (Vector((-0.10, 0.22, DESK_Z)) - p2).normalized()
    shade = lathe("lamp_shade", [(0.012, 0.0), (0.03, -0.006), (0.055, -0.03), (0.075, -0.075), (0.078, -0.09), (0.0765, -0.091)], segs=64, mat=lamp_mat)
    add_mod(shade, "SOLIDIFY", thickness=0.0025, offset=1.0)
    subsurf(shade, 1)
    inner = principled("shade_inner", (1.0, 0.9, 0.75), 0.5, emit=(1.0, 0.72, 0.42), emit_strength=1.6)
    shade.data.materials.append(inner)
    shade.modifiers["solidify"].material_offset = 1
    shade.location = p2
    shade.rotation_mode = "QUATERNION"
    shade.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(shade_dir)
    uv_sphere("lamp_bulb", 0.022, p2 + shade_dir * 0.05, mat=emission("bulb", (1.0, 0.78, 0.5), 14.0), segs=24, rings=12, coll=coll)
    spot = bpy.data.lights.new("lamp_spot", "SPOT")
    spot.energy = 60.0
    spot.color = (1.0, 0.68, 0.40)
    spot.spot_size = math.radians(115)
    spot.spot_blend = 0.9
    spot.shadow_soft_size = 0.035
    so = bpy.data.objects.new("lamp_spot", spot)
    so.location = p2 + shade_dir * 0.03
    so.rotation_mode = "QUATERNION"
    so.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(shade_dir)
    link(so, coll)
    glow = bpy.data.lights.new("lamp_glow", "POINT")
    glow.energy = 2.0
    glow.color = (1.0, 0.66, 0.38)
    glow.shadow_soft_size = 0.05
    go = bpy.data.objects.new("lamp_glow", glow)
    go.location = p2 + Vector((0, 0, 0.06))
    link(go, coll)

    # Mug: speckled stoneware with tea, and a little steam.
    mug_pos = Vector((0.245, -0.005, DESK_Z))
    ceramic = principled("stoneware", (0.62, 0.58, 0.52), 0.42, coat=0.6, coat_rough=0.12)
    n = ceramic.node_tree.nodes
    ln = ceramic.node_tree.links
    tc = node(n, "ShaderNodeTexCoord", (-900, 200))
    vor = node(n, "ShaderNodeTexVoronoi", (-700, 200), Scale=420.0)
    ln.new(tc.outputs["Object"], vor.inputs["Vector"])
    rmp = node(n, "ShaderNodeValToRGB", (-500, 200))
    rmp.color_ramp.elements[0].position = 0.0
    rmp.color_ramp.elements[0].color = (0.10, 0.08, 0.07, 1)
    rmp.color_ramp.elements[1].position = 0.09
    rmp.color_ramp.elements[1].color = (0.62, 0.58, 0.52, 1)
    ln.new(vor.outputs["Distance"], rmp.inputs["Fac"])
    ln.new(rmp.outputs["Color"], n["Principled BSDF"].inputs["Base Color"])
    mug = lathe("mug", [(0.0, 0.0), (0.036, 0.0), (0.039, 0.003), (0.041, 0.02), (0.042, 0.085), (0.0435, 0.092), (0.0405, 0.094), (0.0385, 0.088), (0.037, 0.02), (0.0, 0.012)],
                segs=64, mat=ceramic, loc=tuple(mug_pos))
    subsurf(mug, 1)
    handle_cu = bpy.data.curves.new("mug_handle", "CURVE")
    handle_cu.dimensions = "3D"
    handle_cu.bevel_depth = 0.0055
    handle_cu.bevel_resolution = 6
    sp = handle_cu.splines.new("BEZIER")
    sp.bezier_points.add(2)
    for i, p in enumerate([(0.038, 0, 0.075), (0.068, 0, 0.052), (0.038, 0, 0.022)]):
        bp = sp.bezier_points[i]
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    handle = bpy.data.objects.new("mug_handle", handle_cu)
    handle.data.materials.append(ceramic)
    handle.location = mug_pos
    handle.rotation_euler = (0, 0, math.radians(-25))
    link(handle, coll)
    tea = principled("tea", (0.05, 0.02, 0.008), 0.05, coat=1.0)
    cylinder("tea", 0.0375, 0.001, tuple(mug_pos + Vector((0, 0, 0.079))), tea, segs=48)
    steam = build_steam(coll, mug_pos + Vector((0, 0, 0.093)))

    # Books stacked at the back left, a notebook and pen in front.
    cols = [(0.16, 0.22, 0.27), (0.45, 0.28, 0.16), (0.56, 0.52, 0.44), (0.13, 0.16, 0.15)]
    z = DESK_Z
    pages = principled("pages", (0.52, 0.49, 0.43), 0.85)
    for i, (c, th) in enumerate(zip(cols, (0.032, 0.026, 0.038, 0.022))):
        bw, bd = 0.23 - i * 0.012, 0.16 - i * 0.006
        # hard cover (top and bottom boards + spine at -y) around a paper block: reads as a book, not a slab
        cover = principled(f"book{i}", c, 0.62, sheen=0.3)
        parts = [box(f"book{i}_top", (bw, bd, 0.0025), (0, 0, th / 2 - 0.00125), cover, bevel=0.001, coll=coll),
                 box(f"book{i}_bot", (bw, bd, 0.0025), (0, 0, -th / 2 + 0.00125), cover, bevel=0.001, coll=coll),
                 box(f"book{i}_spine", (0.003, bd, th), (-bw / 2 + 0.0015, 0, 0), cover, bevel=0.001, coll=coll),
                 box(f"book{i}_pages", (bw - 0.005, bd - 0.006, th - 0.004), (0.0005, 0, 0), pages, coll=coll)]
        for pt in parts:
            pt.location = Vector(pt.location) + Vector((-0.30 + i * 0.006, 0.36, z + th / 2))
            pt.rotation_euler = (0, 0, math.radians(8 - i * 5))
        z += th
    paper = principled("paper", (0.55, 0.52, 0.47), 0.8, sss=0.1)
    nb = box("notebook", (0.15, 0.21, 0.008), (-0.31, 0.04, DESK_Z + 0.004), principled("notebook_cover", (0.10, 0.13, 0.19), 0.6, sheen=0.4), bevel=0.0025, coll=coll)
    nb.rotation_euler = (0, 0, math.radians(14))
    pg = box("notebook_page", (0.142, 0.20, 0.002), (-0.31, 0.04, DESK_Z + 0.0085), paper, coll=coll)
    pg.rotation_euler = (0, 0, math.radians(14))
    pen = cylinder("pen", 0.0042, 0.14, (-0.262, 0.012, DESK_Z + 0.0135), principled("pen", (0.02, 0.02, 0.022), 0.25, 0.6), segs=16, axis="Y")
    pen.rotation_euler = (0, 0, math.radians(30))
    build_plant(coll, Vector((0.40, 0.50, DESK_Z)))
    return dict(steam=steam)


def build_plant(coll, at):
    """A small snake plant: a matte ceramic pot and a dozen upright, tapering, slightly twisted blades."""
    pot_mat = principled("pot", (0.30, 0.29, 0.27), 0.7)
    bump_noise(pot_mat, scale=300.0, strength=0.12, distance=0.0008)
    pot = lathe("pot", [(0.0, 0.0), (0.040, 0.0), (0.046, 0.006), (0.050, 0.095), (0.052, 0.100), (0.047, 0.100), (0.045, 0.09), (0.0, 0.088)], segs=64, mat=pot_mat, loc=tuple(at))
    subsurf(pot, 1)
    soil = principled("soil", (0.025, 0.018, 0.012), 0.95)
    cylinder("soil", 0.045, 0.002, tuple(at + Vector((0, 0, 0.09))), soil, segs=48)
    m, nodes, links, b = new_mat("blade")
    tc = node(nodes, "ShaderNodeTexCoord", (-900, 0))
    sep = node(nodes, "ShaderNodeSeparateXYZ", (-700, 0))
    links.new(tc.outputs["UV"], sep.inputs[0])
    # banded green across the blade height, yellow-green margins at the edges (u near 0 or 1)
    wave = node(nodes, "ShaderNodeTexWave", (-700, 200), Scale=3.0, Distortion=6.0, Detail=2.0)
    wave.bands_direction = "Z"
    links.new(tc.outputs["Object"], wave.inputs["Vector"])
    ramp = node(nodes, "ShaderNodeValToRGB", (-500, 200))
    ramp.color_ramp.elements[0].color = (0.020, 0.055, 0.025, 1)
    ramp.color_ramp.elements[1].color = (0.06, 0.14, 0.06, 1)
    links.new(wave.outputs["Fac"], ramp.inputs["Fac"])
    edge = node(nodes, "ShaderNodeMath", (-500, -100), operation="PINGPONG")
    edge.inputs[1].default_value = 0.5
    links.new(sep.outputs["X"], edge.inputs[0])
    er = node(nodes, "ShaderNodeMapRange", (-350, -100))
    er.inputs["From Min"].default_value = 0.04
    er.inputs["From Max"].default_value = 0.10
    er.inputs["To Min"].default_value = 1.0
    er.inputs["To Max"].default_value = 0.0
    links.new(edge.outputs[0], er.inputs["Value"])
    mix = node(nodes, "ShaderNodeMix", (-200, 100))
    mix.data_type = "RGBA"
    mix.inputs["B"].default_value = (0.42, 0.38, 0.10, 1)
    links.new(er.outputs["Result"], mix.inputs["Factor"])
    links.new(ramp.outputs["Color"], mix.inputs["A"])
    links.new(mix.outputs["Result"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = 0.38
    b.inputs["Subsurface Weight"].default_value = 0.15
    b.inputs["Coat Weight"].default_value = 0.3
    rnd = random.Random(11)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new()
    for k in range(9):
        a = k / 9 * 2 * math.pi + rnd.uniform(-0.3, 0.3)
        r0 = rnd.uniform(0.0, 0.03)
        h = rnd.uniform(0.20, 0.34) * (1.0 if k % 3 else 0.7)
        w0 = rnd.uniform(0.036, 0.050)
        lean = rnd.uniform(0.05, 0.22)
        twist = rnd.uniform(-0.6, 0.6)
        face = a + math.pi / 2 + rnd.uniform(-0.5, 0.5)
        base = at + Vector((r0 * math.cos(a), r0 * math.sin(a), 0.088))
        nv, nu = 14, 4
        rows = []
        for j in range(nv + 1):
            v = j / nv
            wv = w0 * (math.sin(math.pi * min(1.0, 0.15 + v * 0.95)) ** 0.6) * (1 - v) ** 0.35 + 0.0008
            out = lean * h * v * v
            c = base + Vector((out * math.cos(a), out * math.sin(a), h * v))
            ang = face + twist * v
            dirv = Vector((math.cos(ang), math.sin(ang), 0))
            nrm = Vector((-math.sin(ang), math.cos(ang), 0))
            row = []
            for i in range(nu + 1):
                u = i / nu
                curl = 0.25 * wv * (2 * u - 1) ** 2  # a slight cup across the blade
                row.append(bm.verts.new(c + dirv * ((u - 0.5) * wv) + nrm * curl))
            rows.append(row)
        for j in range(nv):
            for i in range(nu):
                f = bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
                for l, (uu, vv) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                    l[uvl].uv = (uu / nu, vv / nv)
    ob = mesh_obj("plant", bm, m, coll=coll)
    add_mod(ob, "SOLIDIFY", thickness=0.0015, offset=0.0)


def build_steam(coll, base):
    """Faint steam: a few twisted ribbons with a soft animated noise mask."""
    m, nodes, links, b = new_mat("steam")
    nodes.remove(b)
    tc = node(nodes, "ShaderNodeTexCoord", (-1000, 0))
    mp = node(nodes, "ShaderNodeMapping", (-800, 0))
    mp.inputs["Scale"].default_value = (1.0, 0.6, 1.0)
    links.new(tc.outputs["UV"], mp.inputs["Vector"])
    nz = node(nodes, "ShaderNodeTexNoise", (-600, 0), Scale=2.6, Detail=4.0, Roughness=0.55)
    nz.noise_dimensions = "4D"
    links.new(mp.outputs["Vector"], nz.inputs["Vector"])
    sep = node(nodes, "ShaderNodeSeparateXYZ", (-800, -300))
    links.new(tc.outputs["UV"], sep.inputs[0])
    edge = node(nodes, "ShaderNodeMath", (-600, -300), operation="SINE")
    mul = node(nodes, "ShaderNodeMath", (-700, -300), operation="MULTIPLY")
    mul.inputs[1].default_value = math.pi
    links.new(sep.outputs["X"], mul.inputs[0])
    links.new(mul.outputs[0], edge.inputs[0])
    # fade in over the first part of the height (no hard start at the tea) and out toward the top
    fade = node(nodes, "ShaderNodeFloatCurve", (-600, -450))
    cm = fade.mapping
    pts = cm.curves[0].points
    pts[0].location = (0.0, 0.0)
    pts[1].location = (1.0, 0.0)
    pts.new(0.12, 1.0)
    pts.new(0.45, 0.7)
    cm.update()
    links.new(sep.outputs["Y"], fade.inputs["Value"])
    ramp = node(nodes, "ShaderNodeValToRGB", (-400, 0))
    ramp.color_ramp.elements[0].position = 0.42
    ramp.color_ramp.elements[1].position = 0.78
    links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
    m1 = node(nodes, "ShaderNodeMath", (-200, -200), operation="MULTIPLY")
    links.new(ramp.outputs["Color"], m1.inputs[0])
    links.new(edge.outputs[0], m1.inputs[1])
    m2 = node(nodes, "ShaderNodeMath", (-100, -300), operation="MULTIPLY")
    links.new(m1.outputs[0], m2.inputs[0])
    links.new(fade.outputs[0], m2.inputs[1])
    m3 = node(nodes, "ShaderNodeMath", (0, -300), operation="MULTIPLY")
    m3.inputs[1].default_value = 0.16
    m3.name = "steam_amount"
    links.new(m2.outputs[0], m3.inputs[0])
    tr = node(nodes, "ShaderNodeBsdfTransparent", (0, 100))
    em = node(nodes, "ShaderNodeEmission", (0, 0))
    em.inputs["Color"].default_value = (0.95, 0.88, 0.80, 1)
    em.inputs["Strength"].default_value = 0.7
    mix = node(nodes, "ShaderNodeMixShader", (200, 0))
    links.new(m3.outputs[0], mix.inputs[0])
    links.new(tr.outputs[0], mix.inputs[1])
    links.new(em.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], nodes["Material Output"].inputs["Surface"])
    if hasattr(m, "surface_render_method"):
        m.surface_render_method = "BLENDED"
    obs = []
    for k in range(4):
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new()
        nu, nv, h = 6, 28, 0.20
        rows = []
        for j in range(nv + 1):
            v = j / nv
            ang = v * 2.4 + k * 1.6
            w = 0.020 + 0.045 * v
            cx = 0.016 * math.sin(v * 4.5 + k * 1.3) * v
            cy = 0.010 * math.cos(v * 3.7 + k) * v
            row = []
            for i in range(nu + 1):
                u = i / nu
                off = (u - 0.5) * w
                row.append(bm.verts.new((cx + off * math.cos(ang), cy + off * math.sin(ang), h * v)))
            rows.append(row)
        for j in range(nv):
            for i in range(nu):
                f = bm.faces.new((rows[j][i], rows[j][i + 1], rows[j + 1][i + 1], rows[j + 1][i]))
                for l, (a, bb) in zip(f.loops, ((i, j), (i + 1, j), (i + 1, j + 1), (i, j + 1))):
                    l[uv].uv = (a / nu, bb / nv)
        ob = mesh_obj(f"steam{k}", bm, m, coll=coll)
        ob.location = base
        ob.visible_shadow = False
        obs.append(ob)
    return dict(objs=obs, noise=nz, mapping=mp)


# ---------------------------------------------------------------- the laptop (an original design: separate hinge barrel, no logo)
LAP = dict(w=0.300, d=0.210, base_t=0.0105, lid_t=0.0050, y=0.165, x=0.0)


def build_laptop(coll, lid_angle_deg):
    W, D, BT, LT = LAP["w"], LAP["d"], LAP["base_t"], LAP["lid_t"]
    cx, cy = LAP["x"], LAP["y"]
    alu = aluminium("aluminium")
    alu_base = aluminium("aluminium_base", grille=True)
    alu_dark = principled("hinge", (0.05, 0.052, 0.058), 0.32, 1.0)
    keys_mat = principled("keycap", (0.010, 0.010, 0.012), 0.72)
    # the backlight: a soft, neutral glow from under the keys, seen through the gaps
    well_mat = emission("key_backlight", (0.80, 0.86, 1.0), 0.0)
    pad_mat = principled("trackpad", (0.42, 0.425, 0.44), 0.45, 1.0)
    base = rounded_slab("laptop_base", W, D, BT, 0.011, bevel=0.0020, mat=alu_base, z0=0.0, coll=coll)
    base.location = (cx, cy, DESK_Z + 0.0015)  # sits 1.5 mm up on rubber feet
    top = DESK_Z + 0.0015 + BT
    foot = principled("rubber", (0.01, 0.01, 0.01), 0.8)
    for fx in (-0.12, 0.12):
        for fy in (-0.085, 0.085):
            cylinder("foot", 0.006, 0.0015, (cx + fx, cy + fy, DESK_Z + 0.00075), foot, segs=16)
    kb_cy = cy + 0.030
    well = rounded_slab("key_well", 0.274, 0.106, 0.0004, 0.004, bevel=0, mat=well_mat, z0=top - 0.0003, coll=coll)
    well.location = (cx, kb_cy, 0)
    rows = [[1] * 14, [1] * 13 + [1.5], [1.5] + [1] * 12 + [1], [1.8] + [1] * 11 + [1.7], [2.3] + [1] * 10 + [2.2], [1, 1, 1, 1.25, 5.0, 1.25, 1, 1, 1, 1]]
    pitch, gap = 0.0186, 0.0030
    total_w = 14.5 * pitch
    bm = bmesh.new()
    y = kb_cy + 0.104 / 2 - 0.006
    for r, row in enumerate(rows):
        h = 0.0090 if r == 0 else 0.0156
        y -= h / 2
        x = cx - total_w / 2
        for u in row:
            kw = u * pitch - gap
            mtx = Matrix.LocRotScale(Vector((x + u * pitch / 2, y, top + 0.0006)), None, Vector((kw, h, 0.0013)))
            bmesh.ops.create_cube(bm, size=1.0, matrix=mtx)
            x += u * pitch
        y -= h / 2 + gap
    keys = mesh_obj("keys", bm, keys_mat, coll=coll)
    add_mod(keys, "BEVEL", width=0.0012, segments=3)
    add_mod(keys, "WEIGHTED_NORMAL")
    pad = rounded_slab("trackpad", 0.118, 0.072, 0.0003, 0.005, bevel=0, mat=pad_mat, z0=top - 0.0002, coll=coll)
    pad.location = (cx, cy - 0.060, 0)
    hinge_y = cy + D / 2 - 0.0045
    barrel = cylinder("hinge_barrel", 0.0042, 0.235, (cx, hinge_y, top + 0.0004), alu_dark, segs=32, axis="X")
    subsurf(barrel, 1)
    # Lid: pivots on the barrel. Local frame: hinge edge at y=0, lid toward -y when closed, inner face at z=0.
    pivot = bpy.data.objects.new("lid_pivot", None)
    pivot.location = (cx, hinge_y, top + 0.0004)
    pivot.rotation_euler = (-math.radians(lid_angle_deg), 0, 0)
    link(pivot, coll)
    lid = rounded_slab("lid", W, D - 0.006, LT, 0.011, bevel=0.0018, mat=alu, z0=0.0, coll=coll)
    for v in lid.data.vertices:
        v.co.y -= (D - 0.006) / 2 - 0.004
    lid.parent = pivot
    # black glass over the inner face (glossy: catches the lamp and the window), the display under it
    bezel = principled("bezel", (0.003, 0.003, 0.004), 0.05, coat=1.0, coat_rough=0.02)
    bz = rounded_slab("bezel", W - 0.004, D - 0.010, 0.0004, 0.009, bevel=0, mat=bezel, z0=-0.0004, coll=coll)
    for v in bz.data.vertices:
        v.co.y -= (D - 0.010) / 2 - 0.002
    bz.parent = pivot
    sw, sh, y_bottom = SCREEN_W, SCREEN_H, SCREEN_Y_BOTTOM
    scr_mat = screen_material()
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new()
    corners = [(-sw / 2, y_bottom, (0, 0)), (-sw / 2, y_bottom - sh, (0, 1)), (sw / 2, y_bottom - sh, (1, 1)), (sw / 2, y_bottom, (1, 0))]
    vs = [bm.verts.new((x, y, -0.00045)) for x, y, _ in corners]
    f = bm.faces.new(vs)
    for l, (_, _, uv) in zip(f.loops, corners):
        l[uvl].uv = uv
    bm.normal_update()
    if f.normal.z > 0:
        f.normal_flip()
    disp = mesh_obj("display", bm, scr_mat, smooth_shade=False, coll=coll)
    disp.parent = pivot
    disp.visible_shadow = False
    cam_dot = cylinder("webcam", 0.0011, 0.0002, (0, y_bottom - sh - 0.0045, -0.0006), principled("lens", (0.0, 0.0, 0.01), 0.05, coat=1.0), segs=16)
    cam_dot.parent = pivot
    # the screen's light on the desk and keyboard: neutral, slightly cool, soft; low specular so the aluminium doesn't get a hot spot
    sl = bpy.data.lights.new("screen_light", "AREA")
    sl.shape = "RECTANGLE"
    sl.size = sw
    sl.size_y = sh
    sl.energy = 1.4
    sl.specular_factor = 0.15
    sl.color = (0.82, 0.88, 1.0)
    slo = bpy.data.objects.new("screen_light", sl)
    slo.parent = pivot
    slo.location = (0, y_bottom - sh / 2, -0.004)
    link(slo, coll)
    return dict(pivot=pivot, lid=lid, screen_light=sl, backlight=well_mat, top=top, display=disp, keys=keys)


def screen_material():
    """Black, unlit, no reflections in the beauty pass. AOVs carry the matte and the UVs for the post step."""
    m, nodes, links, b = new_mat("screen")
    nodes.remove(b)
    e = node(nodes, "ShaderNodeEmission", (0, 0))
    e.inputs["Color"].default_value = (0, 0, 0, 1)
    e.inputs["Strength"].default_value = 0.0
    links.new(e.outputs[0], nodes["Material Output"].inputs["Surface"])
    # one colour AOV: (u, v, 1). The blue channel is the screen's coverage (antialiased, motion-blurred like the beauty);
    # u and v come premultiplied by it. (A separate value AOV came out empty in this EEVEE build.)
    tc = node(nodes, "ShaderNodeTexCoord", (-500, -350))
    sep = node(nodes, "ShaderNodeSeparateXYZ", (-300, -350))
    links.new(tc.outputs["UV"], sep.inputs[0])
    cmb = node(nodes, "ShaderNodeCombineXYZ", (-150, -350))
    links.new(sep.outputs["X"], cmb.inputs["X"])
    links.new(sep.outputs["Y"], cmb.inputs["Y"])
    cmb.inputs["Z"].default_value = 1.0
    a2 = node(nodes, "ShaderNodeOutputAOV", (0, -350))
    a2.aov_name = AOV_UV
    links.new(cmb.outputs[0], a2.inputs["Color"])
    return m


def screen_corners_world(lap):
    """The active area's corners in world space: top-left, top-right, bottom-right, bottom-left as the viewer sees them."""
    sw, sh, yb = SCREEN_W, SCREEN_H, SCREEN_Y_BOTTOM
    mw = lap["pivot"].matrix_world
    z = -0.00045
    return [mw @ Vector(p) for p in ((-sw / 2, yb - sh, z), (sw / 2, yb - sh, z), (sw / 2, yb, z), (-sw / 2, yb, z))]
