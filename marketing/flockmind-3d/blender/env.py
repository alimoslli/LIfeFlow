"""The room, the desk and its props, and the laptop for the Flockmind 3D style test."""
import math
import random

import bmesh
import bpy
from mathutils import Vector

from util import (add_mod, box, cylinder, lathe, link, mesh_obj, new_mat, node, principled, rounded_slab, bump_noise, subsurf, uv_sphere)

DESK_Z = 0.74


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
    ramp.color_ramp.elements[0].color = (0.085, 0.040, 0.020, 1)
    ramp.color_ramp.elements[1].position = 0.85
    ramp.color_ramp.elements[1].color = (0.26, 0.135, 0.065, 1)
    links.new(mix.outputs["Result"], ramp.inputs["Fac"])
    links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    rr = node(nodes, "ShaderNodeMapRange", (-400, -250))
    rr.inputs["To Min"].default_value = 0.30
    rr.inputs["To Max"].default_value = 0.48
    links.new(mix.outputs["Result"], rr.inputs["Value"])
    links.new(rr.outputs["Result"], b.inputs["Roughness"])
    bp = node(nodes, "ShaderNodeBump", (-200, -400), Strength=0.08, Distance=0.002)
    links.new(mix.outputs["Result"], bp.inputs["Height"])
    links.new(bp.outputs["Normal"], b.inputs["Normal"])
    b.inputs["Coat Weight"].default_value = 0.25
    b.inputs["Coat Roughness"].default_value = 0.18
    return m


def aluminium(name="aluminium", color=(0.78, 0.785, 0.80), rough=0.30):
    m = principled(name, color, rough, 1.0)
    bump_noise(m, scale=2600.0, strength=0.025, distance=0.0002)
    return m


def plaster(name, color):
    m = principled(name, color, 0.85)
    bump_noise(m, scale=60.0, strength=0.06, distance=0.003)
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
def build_room(coll):
    walnut = wood_material()
    # Desk: a thick walnut slab on a dark frame.
    desk = rounded_slab("desk", 1.9, 0.86, 0.035, 0.012, bevel=0.004, mat=walnut, z0=DESK_Z - 0.035, coll=coll)
    desk.location = (0.1, 0.25, 0)
    leg_mat = principled("desk_frame", (0.02, 0.02, 0.022), 0.45, 0.8)
    for x in (-0.82, 1.02):
        box(f"desk_leg_{x}", (0.04, 0.7, 0.70), (x, 0.25, 0.35), leg_mat, bevel=0.004, coll=coll)
    # Back wall with a window opening, left wall, floor.
    wall_mat = plaster("wall", (0.105, 0.11, 0.135))
    y_wall = 0.70
    wx0, wx1, wz0, wz1 = -0.05, 1.35, 1.0, 2.35
    bm = bmesh.new()
    def quad(x0, x1, z0, z1):
        vs = [bm.verts.new((x0, y_wall, z0)), bm.verts.new((x1, y_wall, z0)), bm.verts.new((x1, y_wall, z1)), bm.verts.new((x0, y_wall, z1))]
        bm.faces.new(vs)
    quad(-2.5, wx0, 0, 3.2); quad(wx1, 3.0, 0, 3.2); quad(wx0, wx1, 0, wz0); quad(wx0, wx1, wz1, 3.2)
    wall = mesh_obj("back_wall", bm, wall_mat, coll=coll)
    for p in wall.data.polygons:
        p.use_smooth = False
    # window reveal (wall thickness) and frame
    frame_mat = principled("window_frame", (0.62, 0.60, 0.56), 0.55)
    t = 0.12
    box("reveal_l", (0.02, t, wz1 - wz0), (wx0 - 0.01, y_wall + t / 2, (wz0 + wz1) / 2), wall_mat, coll=coll)
    box("reveal_r", (0.02, t, wz1 - wz0), (wx1 + 0.01, y_wall + t / 2, (wz0 + wz1) / 2), wall_mat, coll=coll)
    box("reveal_t", (wx1 - wx0, t, 0.02), ((wx0 + wx1) / 2, y_wall + t / 2, wz1 + 0.01), wall_mat, coll=coll)
    box("sill", (wx1 - wx0 + 0.1, t + 0.06, 0.03), ((wx0 + wx1) / 2, y_wall + t / 2 - 0.03, wz0 - 0.015), frame_mat, bevel=0.004, coll=coll)
    fy = y_wall + t - 0.02
    for x in (wx0 + 0.025, (wx0 + wx1) / 2, wx1 - 0.025):
        box(f"mullion_{x:.2f}", (0.045, 0.05, wz1 - wz0), (x, fy, (wz0 + wz1) / 2), frame_mat, bevel=0.005, coll=coll)
    for z in (wz0 + 0.025, wz0 + 0.86, wz1 - 0.025):
        box(f"transom_{z:.2f}", (wx1 - wx0, 0.05, 0.045), ((wx0 + wx1) / 2, fy, z), frame_mat, bevel=0.005, coll=coll)
    # glass: faint reflection, mostly see-through
    glass = principled("window_glass", (0.6, 0.7, 0.8), 0.04, alpha=0.08)
    glass.surface_render_method = "BLENDED" if hasattr(glass, "surface_render_method") else None
    bm = bmesh.new()
    vs = [bm.verts.new((wx0, fy + 0.01, wz0)), bm.verts.new((wx1, fy + 0.01, wz0)), bm.verts.new((wx1, fy + 0.01, wz1)), bm.verts.new((wx0, fy + 0.01, wz1))]
    bm.faces.new(vs)
    mesh_obj("glass", bm, glass, coll=coll)
    # left wall and floor (mostly in shadow; they catch bounce)
    box("left_wall", (0.02, 4.0, 3.2), (-1.3, -0.8, 1.6), wall_mat, coll=coll)
    box("floor", (6, 6, 0.02), (0, 0, -0.01), principled("floor", (0.05, 0.035, 0.025), 0.6), coll=coll)
    # Sheer curtain gathered at the window's left.
    build_city(coll, y_wall)
    build_fairy_lights(coll, wx0, wx1, wz1, y_wall)
    return dict(window=(wx0, wx1, wz0, wz1), y_wall=y_wall)


def build_curtain(coll, x0, y, ztop):
    mat = principled("curtain", (0.55, 0.47, 0.40), 0.9, sheen=0.6, sheen_rough=0.4, sss=0.2)
    bm = bmesh.new()
    nx, nz, width, height = 40, 30, 0.32, 1.95
    grid = []
    for j in range(nz + 1):
        z = ztop - height * j / nz
        row = []
        for i in range(nx + 1):
            u = i / nx
            x = x0 - 0.06 + width * u * (1 - 0.18 * j / nz)
            yy = y + 0.035 * math.sin(u * math.pi * 7.5 + 0.4) + 0.012 * math.sin(u * 31) - 0.03
            row.append(bm.verts.new((x, yy, z)))
        grid.append(row)
    for j in range(nz):
        for i in range(nx):
            bm.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]))
    ob = mesh_obj("curtain", bm, mat, coll=coll)
    add_mod(ob, "SOLIDIFY", thickness=0.002)
    subsurf(ob, 1)


def build_city(coll, y_wall):
    """Night city outside: dark sky, building silhouettes and lots of small lights that the lens turns into bokeh."""
    rnd = random.Random(7)
    sky, nodes, links, b = new_mat("sky")
    nodes.remove(b)
    tc = node(nodes, "ShaderNodeTexCoord", (-800, 0))
    sep = node(nodes, "ShaderNodeSeparateXYZ", (-600, 0))
    links.new(tc.outputs["Object"], sep.inputs[0])
    ramp = node(nodes, "ShaderNodeValToRGB", (-400, 0))
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (0.030, 0.028, 0.050, 1)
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
    light_mats = [emission(f"citylight_{i}", c, s) for i, (c, s) in enumerate([((1.0, 0.62, 0.30), 6.0), ((1.0, 0.80, 0.55), 5.0), ((0.55, 0.75, 1.0), 4.0), ((1.0, 0.45, 0.25), 5.0), ((0.9, 0.9, 1.0), 3.5)])]
    # buildings at 15-45 m, lit windows as small emissive quads
    bm_b = bmesh.new()
    bm_l = [bmesh.new() for _ in light_mats]
    for k in range(40):
        d = rnd.uniform(35, 90)
        x = rnd.uniform(-30, 45)
        w = rnd.uniform(5, 14)
        h = rnd.uniform(6, 40)
        bmesh.ops.create_cube(bm_b, size=1, matrix=__import__("mathutils").Matrix.LocRotScale(Vector((x, y_wall + d, h / 2 - 2)), None, Vector((w, 3, h))))
        for _ in range(int(w * h / 1.6)):
            if rnd.random() < 0.55:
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
    # many small city lights placed along sight lines through the window, so the lens turns them into bokeh
    cam = Vector((0.46, -0.82, 1.40))
    bm_s = [bmesh.new() for _ in range(3)]
    cols = [((1.0, 0.55, 0.22), 7.0), ((1.0, 0.78, 0.50), 6.0), ((0.55, 0.72, 1.0), 5.0)]
    for k in range(260):
        through = Vector((rnd.uniform(-0.05, 1.3), y_wall + 0.1, rnd.uniform(1.0, 1.75)))
        d = rnd.uniform(20, 80)
        p = cam + (through - cam).normalized() * d
        p.z = min(p.z, rnd.uniform(-3, 12))
        bmesh.ops.create_icosphere(bm_s[k % 3], subdivisions=1, radius=rnd.uniform(0.06, 0.16) * d / 40, matrix=__import__("mathutils").Matrix.Translation(p))
    for i, (b_, (c, st)) in enumerate(zip(bm_s, cols)):
        mesh_obj(f"street_lights_{i}", b_, emission(f"street{i}", c, st), coll=coll)


def build_fairy_lights(coll, wx0, wx1, wz1, y_wall):
    wire = principled("fairy_wire", (0.02, 0.02, 0.02), 0.5)
    bulb = emission("fairy_bulb", (1.0, 0.68, 0.34), 22.0)
    bm_b = bmesh.new()
    pts = []
    a, bb = Vector((wx0 - 0.1, y_wall - 0.03, wz1 + 0.06)), Vector((wx1 + 0.05, y_wall - 0.03, wz1 + 0.10))
    n = 34
    for i in range(n + 1):
        u = i / n
        p = a.lerp(bb, u)
        p.z -= 0.16 * math.sin(math.pi * ((u * 2.0) % 1.0))  # two swags
        pts.append(p)
        if i % 1 == 0:
            bmesh.ops.create_icosphere(bm_b, subdivisions=2, radius=0.008, matrix=__import__("mathutils").Matrix.Translation(p + Vector((0, 0, -0.012))))
    mesh_obj("fairy_bulbs", bm_b, bulb, coll=coll)
    cu = bpy.data.curves.new("fairy_wire", "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = 0.0012
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (*p, 1)
    ob = bpy.data.objects.new("fairy_wire", cu)
    ob.data.materials.append(wire)
    link(ob, coll)


# ---------------------------------------------------------------- props
def build_props(coll):
    # Desk lamp: weighted base, two arms, a dome shade aimed at the desk. An original design.
    lamp_mat = principled("lamp_paint", (0.30, 0.40, 0.33), 0.38, 0.0, coat=0.5, coat_rough=0.2)
    brass = principled("brass", (0.80, 0.58, 0.30), 0.28, 1.0)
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
    shade_dir = (Vector((-0.08, 0.16, DESK_Z)) - p2).normalized()
    shade = lathe("lamp_shade", [(0.012, 0.0), (0.03, -0.006), (0.055, -0.03), (0.075, -0.075), (0.078, -0.09), (0.0765, -0.091)], segs=64, mat=lamp_mat)
    add_mod(shade, "SOLIDIFY", thickness=0.0025, offset=1.0)
    subsurf(shade, 1)
    inner = principled("shade_inner", (1.0, 0.9, 0.75), 0.5, emit=(1.0, 0.72, 0.42), emit_strength=1.2)
    shade.data.materials.append(inner)
    # solidify gives the inside its own material slot
    shade.modifiers["solidify"].material_offset = 1
    shade.location = p2
    shade.rotation_mode = "QUATERNION"
    shade.rotation_quaternion = Vector((0, 0, -1)).rotation_difference(shade_dir)
    bulb = uv_sphere("lamp_bulb", 0.022, p2 + shade_dir * 0.05, mat=emission("bulb", (1.0, 0.78, 0.5), 12.0), segs=24, rings=12, coll=coll)
    # the lamp's light: a warm spot from the shade and a soft glow around the bulb
    spot = bpy.data.lights.new("lamp_spot", "SPOT")
    spot.energy = 30.0
    spot.color = (1.0, 0.70, 0.42)
    spot.spot_size = math.radians(115)
    spot.spot_blend = 0.85
    spot.shadow_soft_size = 0.03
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

    # Mug with tea, a little steam above it.
    ceramic = principled("ceramic", (0.80, 0.42, 0.26), 0.22, coat=1.0, coat_rough=0.05)
    mug = lathe("mug", [(0.0, 0.0), (0.036, 0.0), (0.039, 0.003), (0.041, 0.02), (0.042, 0.085), (0.0435, 0.092), (0.0405, 0.094), (0.0385, 0.088), (0.037, 0.02), (0.0, 0.012)],
                segs=64, mat=ceramic, loc=(0.255, 0.015, DESK_Z))
    subsurf(mug, 1)
    handle_cu = bpy.data.curves.new("mug_handle", "CURVE")
    handle_cu.dimensions = "3D"
    handle_cu.bevel_depth = 0.0055
    handle_cu.bevel_resolution = 6
    sp = handle_cu.splines.new("BEZIER")
    sp.bezier_points.add(2)
    hp = [(0.038, 0, 0.075), (0.068, 0, 0.052), (0.038, 0, 0.022)]
    for i, p in enumerate(hp):
        bp = sp.bezier_points[i]
        bp.co = p
        bp.handle_left_type = bp.handle_right_type = "AUTO"
    handle = bpy.data.objects.new("mug_handle", handle_cu)
    handle.data.materials.append(ceramic)
    handle.location = (0.255, 0.015, DESK_Z)
    handle.rotation_euler = (0, 0, math.radians(-35))
    link(handle, coll)
    tea = principled("tea", (0.06, 0.025, 0.01), 0.05, coat=1.0)
    t = cylinder("tea", 0.0375, 0.001, (0.255, 0.015, DESK_Z + 0.079), tea, segs=48)
    steam = build_steam(coll, Vector((0.255, 0.015, DESK_Z + 0.095)))

    # Books stacked at the back left, a notebook and pencil in front.
    cols = [(0.22, 0.30, 0.36), (0.55, 0.36, 0.20), (0.62, 0.58, 0.48), (0.18, 0.22, 0.20)]
    z = DESK_Z
    for i, (c, th) in enumerate(zip(cols, (0.032, 0.026, 0.038, 0.022))):
        bk = box(f"book{i}", (0.23 - i * 0.012, 0.16 - i * 0.006, th), (-0.30 + i * 0.006, 0.36, z + th / 2), principled(f"book{i}", c, 0.7, sheen=0.3), bevel=0.003, coll=coll)
        bk.rotation_euler = (0, 0, math.radians(8 - i * 5))
        z += th
    paper = principled("paper", (0.82, 0.79, 0.72), 0.8, sss=0.1)
    nb = box("notebook", (0.15, 0.21, 0.008), (-0.29, 0.06, DESK_Z + 0.004), principled("notebook_cover", (0.12, 0.16, 0.24), 0.6, sheen=0.4), bevel=0.0025, coll=coll)
    nb.rotation_euler = (0, 0, math.radians(14))
    pg = box("notebook_page", (0.142, 0.20, 0.002), (-0.29, 0.06, DESK_Z + 0.0085), paper, coll=coll)
    pg.rotation_euler = (0, 0, math.radians(14))
    pencil = cylinder("pencil", 0.0035, 0.16, (-0.245, 0.03, DESK_Z + 0.0125), principled("pencil", (0.85, 0.62, 0.15), 0.4), segs=6, axis="Y")
    pencil.rotation_euler = (0, 0, math.radians(30))
    # a small plant at the back right
    pot = lathe("pot", [(0.0, 0.0), (0.035, 0.0), (0.045, 0.07), (0.047, 0.075), (0.042, 0.075), (0.0, 0.065)], mat=principled("pot", (0.75, 0.72, 0.66), 0.5), loc=(0.36, 0.48, DESK_Z))
    leaf = principled("leaf", (0.06, 0.20, 0.07), 0.45, sss=0.2)
    rnd = random.Random(3)
    for k in range(9):
        a = k / 9 * 2 * math.pi + rnd.uniform(-0.2, 0.2)
        lf = uv_sphere(f"leaf{k}", 0.03, (0, 0, 0), (1.0, 0.38, 0.12), leaf, segs=16, rings=8, coll=coll)
        lf.location = (0.36 + 0.03 * math.cos(a), 0.48 + 0.03 * math.sin(a), DESK_Z + 0.085 + rnd.uniform(0, 0.03))
        lf.rotation_euler = (rnd.uniform(-0.3, 0.3), -0.6 - rnd.uniform(0, 0.4), a)
    return dict(steam=steam)


def build_steam(coll, base):
    """Faint steam: a few twisted ribbons with a soft animated noise mask."""
    m, nodes, links, b = new_mat("steam")
    nodes.remove(b)
    tc = node(nodes, "ShaderNodeTexCoord", (-1000, 0))
    mp = node(nodes, "ShaderNodeMapping", (-800, 0))
    links.new(tc.outputs["UV"], mp.inputs["Vector"])
    nz = node(nodes, "ShaderNodeTexNoise", (-600, 0), Scale=3.0, Detail=3.0)
    nz.noise_dimensions = "4D"
    links.new(mp.outputs["Vector"], nz.inputs["Vector"])
    sep = node(nodes, "ShaderNodeSeparateXYZ", (-800, -300))
    links.new(tc.outputs["UV"], sep.inputs[0])
    # fade at the sides (u) and toward the top (v)
    edge = node(nodes, "ShaderNodeMath", (-600, -300), operation="SINE")
    mul = node(nodes, "ShaderNodeMath", (-700, -300), operation="MULTIPLY")
    mul.inputs[1].default_value = math.pi
    links.new(sep.outputs["X"], mul.inputs[0])
    links.new(mul.outputs[0], edge.inputs[0])
    top = node(nodes, "ShaderNodeMath", (-600, -450), operation="SUBTRACT")
    top.inputs[0].default_value = 1.0
    links.new(sep.outputs["Y"], top.inputs[1])
    ramp = node(nodes, "ShaderNodeValToRGB", (-400, 0))
    ramp.color_ramp.elements[0].position = 0.45
    ramp.color_ramp.elements[1].position = 0.75
    links.new(nz.outputs["Fac"], ramp.inputs["Fac"])
    m1 = node(nodes, "ShaderNodeMath", (-200, -200), operation="MULTIPLY")
    links.new(ramp.outputs["Color"], m1.inputs[0])
    links.new(edge.outputs[0], m1.inputs[1])
    m2 = node(nodes, "ShaderNodeMath", (-100, -300), operation="MULTIPLY")
    links.new(m1.outputs[0], m2.inputs[0])
    links.new(top.outputs[0], m2.inputs[1])
    m3 = node(nodes, "ShaderNodeMath", (0, -300), operation="MULTIPLY")
    m3.inputs[1].default_value = 0.10
    links.new(m2.outputs[0], m3.inputs[0])
    tr = node(nodes, "ShaderNodeBsdfTransparent", (0, 100))
    em = node(nodes, "ShaderNodeEmission", (0, 0))
    em.inputs["Color"].default_value = (0.95, 0.86, 0.78, 1)
    em.inputs["Strength"].default_value = 0.6
    mix = node(nodes, "ShaderNodeMixShader", (200, 0))
    links.new(m3.outputs[0], mix.inputs[0])
    links.new(tr.outputs[0], mix.inputs[1])
    links.new(em.outputs[0], mix.inputs[2])
    links.new(mix.outputs[0], nodes["Material Output"].inputs["Surface"])
    if hasattr(m, "surface_render_method"):
        m.surface_render_method = "BLENDED"
    obs = []
    for k in range(3):
        bm = bmesh.new()
        uv = bm.loops.layers.uv.new()
        nu, nv, h = 6, 24, 0.16
        rows = []
        for j in range(nv + 1):
            v = j / nv
            ang = v * 2.2 + k * 2.1
            w = 0.018 + 0.03 * v
            cx = 0.012 * math.sin(v * 5 + k) * v
            row = []
            for i in range(nu + 1):
                u = i / nu
                off = (u - 0.5) * w
                row.append(bm.verts.new((cx + off * math.cos(ang), off * math.sin(ang), h * v)))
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
LAP = dict(w=0.300, d=0.210, base_t=0.0105, lid_t=0.0052, y=0.165, x=0.0)


def build_laptop(coll, screen_image_path):
    W, D, BT, LT = LAP["w"], LAP["d"], LAP["base_t"], LAP["lid_t"]
    cx, cy = LAP["x"], LAP["y"]
    alu = aluminium()
    alu_dark = principled("hinge", (0.06, 0.062, 0.07), 0.35, 1.0)
    keys_mat = principled("keycap", (0.035, 0.036, 0.04), 0.55, sheen=0.25, sheen_rough=0.5)
    well_mat = principled("key_well", (0.01, 0.01, 0.012), 0.6, emit=(1.0, 0.86, 0.66), emit_strength=0.0)
    pad_mat = principled("trackpad", (0.62, 0.63, 0.65), 0.36, 1.0)
    base = rounded_slab("laptop_base", W, D, BT, 0.010, bevel=0.0018, mat=alu, z0=DESK_Z, coll=coll)
    base.location = (cx, cy, 0)
    top = DESK_Z + BT
    # a soft rubber foot shadow gap: the base sits 1.5 mm up on feet
    base.location.z = 0.0015
    top += 0.0015
    # keyboard well and keys (toward the hinge), trackpad in front
    kb_cy = cy + 0.030
    well = rounded_slab("key_well", 0.272, 0.104, 0.0004, 0.004, bevel=0, mat=well_mat, z0=top - 0.0003, coll=coll)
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
            m = __import__("mathutils").Matrix.LocRotScale(Vector((x + u * pitch / 2, y, top + 0.0006)), None, Vector((kw, h, 0.0013)))
            bmesh.ops.create_cube(bm, size=1.0, matrix=m)
            x += u * pitch
        y -= h / 2 + gap
    keys = mesh_obj("keys", bm, keys_mat, coll=coll)
    add_mod(keys, "BEVEL", width=0.0012, segments=3)
    add_mod(keys, "WEIGHTED_NORMAL")
    pad = rounded_slab("trackpad", 0.118, 0.072, 0.0003, 0.005, bevel=0, mat=pad_mat, z0=top - 0.0002, coll=coll)
    pad.location = (cx, cy - 0.060, 0)
    # hinge barrel across the back
    hinge_y = cy + D / 2 - 0.0045
    barrel = cylinder("hinge_barrel", 0.0042, 0.235, (cx, hinge_y, top + 0.0004), alu_dark, segs=32, axis="X")
    subsurf(barrel, 1)
    # Lid: pivots on the barrel. Local frame: hinge edge at y=0, lid toward -y when closed, inner face at z=0.
    pivot = bpy.data.objects.new("lid_pivot", None)
    pivot.location = (cx, hinge_y, top + 0.0004)
    link(pivot, coll)
    lid = rounded_slab("lid", W, D - 0.006, LT, 0.010, bevel=0.0016, mat=alu, z0=0.0, coll=coll)
    for v in lid.data.vertices:
        v.co.y -= (D - 0.006) / 2 - 0.004
    lid.parent = pivot
    # bezel glass over the inner face, and the display under it
    bezel = principled("bezel", (0.004, 0.004, 0.005), 0.05, coat=1.0, coat_rough=0.02)
    bz = rounded_slab("bezel", W - 0.004, D - 0.010, 0.0004, 0.008, bevel=0, mat=bezel, z0=-0.0004, coll=coll)
    for v in bz.data.vertices:
        v.co.y -= (D - 0.010) / 2 - 0.002
    bz.parent = pivot
    sw, sh = 0.2864, 0.1790  # 16:10 active area
    y_bottom = -0.0150      # bottom edge of the picture (near the hinge)
    scr_mat, scr_nodes = screen_material(screen_image_path)
    bm = bmesh.new()
    uvl = bm.loops.layers.uv.new()
    # vertices: picture bottom at y_bottom, top at y_bottom - sh. Facing -z (into the keyboard when closed).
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
    # the webcam: a tiny dark lens in the top bezel
    cam_dot = cylinder("webcam", 0.0011, 0.0002, (0, y_bottom - sh - 0.0045, -0.0006), principled("lens", (0.0, 0.0, 0.01), 0.05, coat=1.0), segs=16)
    cam_dot.parent = pivot
    # The screen's light on the room: a rectangle light just in front of the display, parented to the lid.
    sl = bpy.data.lights.new("screen_light", "AREA")
    sl.shape = "RECTANGLE"
    sl.size = sw
    sl.size_y = sh
    sl.energy = 0.0
    sl.specular_factor = 0.12  # light the room and his hands, without a hot reflection on the aluminium
    sl.color = (0.72, 0.78, 1.0)
    sl.shadow_soft_size = 0.1
    slo = bpy.data.objects.new("screen_light", sl)
    slo.parent = pivot
    slo.location = (0, y_bottom - sh / 2, -0.004)
    # area lights shine along their local -Z, which is out of the display (the display faces the lid's -Z)
    link(slo, coll)
    return dict(pivot=pivot, lid=lid, screen_mat=scr_mat, screen_nodes=scr_nodes, screen_light=sl, well=well_mat, top=top,
                front_y=cy - D / 2, hinge=(cx, hinge_y, top + 0.0004), lid_len=D - 0.006 - 0.004, display=disp)


def screen_material(path):
    m, nodes, links, b = new_mat("screen")
    tex = node(nodes, "ShaderNodeTexImage", (-700, 200))
    img = bpy.data.images.load(path)
    tex.image = img
    tex.interpolation = "Cubic"
    tex.extension = "EXTEND"
    strength = node(nodes, "ShaderNodeValue", (-700, -100))
    strength.name = "wake"
    strength.outputs[0].default_value = 0.0
    b.inputs["Base Color"].default_value = (0.003, 0.003, 0.004, 1)
    b.inputs["Roughness"].default_value = 0.08
    b.inputs["Specular IOR Level"].default_value = 0.55
    b.inputs["Coat Weight"].default_value = 0.6
    b.inputs["Coat Roughness"].default_value = 0.03
    links.new(tex.outputs["Color"], b.inputs["Emission Color"])
    links.new(strength.outputs[0], b.inputs["Emission Strength"])
    return m, dict(tex=tex, img=img, wake=strength)
