"""The character: an original young developer in a cosy hoodie, designer-toy proportions.

One armature drives everything. The hands are box-modelled subdivision cages (palm, four fingers, thumb) weighted to
finger bones; the sleeves are tubes weighted to the arm; head, hair and hoodie ride the spine bones. The arms use IK to
empties that the animation keys every frame, so the fingertips can follow the lid's edge exactly.
"""
import math
import random

import bmesh
import bpy
from mathutils import Matrix, Quaternion, Vector

import env
from util import (add_mod, clamp, ease_in_out, ease_out, ellipse_ring, lerp, link, loft, mesh_obj, new_mat, node, principled, seg, smooth, smoother,
                  subsurf, uv_sphere)

# ---------------------------------------------------------------- proportions (metres, world space at rest)
HIPS = Vector((0.0, -0.40, 0.52))
CHEST = Vector((0.0, -0.37, 0.80))
NECK = Vector((0.0, -0.355, 1.02))
HEAD_BASE = Vector((0.0, -0.35, 1.075))
HEAD_C = Vector((0.0, -0.345, 1.205))
SHOULDER_X, SHOULDER_Z, SHOULDER_Y = 0.165, 0.975, -0.345
UPPER, FORE = 0.27, 0.255
FINGERS = {  # name: (x at knuckle, knuckle y, segment lengths, width) - chunky, rounded, clearly separate
    "index": (-0.0155, 0.060, (0.028, 0.019, 0.017), 0.0090),
    "middle": (-0.0049, 0.063, (0.030, 0.020, 0.018), 0.0094),
    "ring": (0.0054, 0.061, (0.028, 0.019, 0.017), 0.0089),
    "pinky": (0.0158, 0.056, (0.022, 0.015, 0.015), 0.0080),
}
THUMB = ((-0.021, 0.014, -0.004), (0.021, 0.019, 0.018))


# ---------------------------------------------------------------- materials
def skin_material():
    m = principled("skin", (0.80, 0.52, 0.38), 0.42, sss=0.35, sss_radius=(1.0, 0.38, 0.22), sss_scale=0.012, spec=0.45, coat=0.08, coat_rough=0.35)
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    tc = node(nodes, "ShaderNodeTexCoord", (-900, -300))
    nz = node(nodes, "ShaderNodeTexNoise", (-700, -300), Scale=900.0, Detail=3.0)
    links.new(tc.outputs["Object"], nz.inputs["Vector"])
    bp = node(nodes, "ShaderNodeBump", (-400, -300), Strength=0.04, Distance=0.0003)
    links.new(nz.outputs["Fac"], bp.inputs["Height"])
    links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m


def fabric_material(name, color, scale=420.0, rib=False):
    """Cotton fleece: sheen, a fine fuzz, soft large folds. rib=True adds fine ribs (cuffs) along the arm."""
    m = principled(name, color, 0.85, sheen=1.0, sheen_rough=0.3, sheen_tint=(1.0, 0.82, 0.7), spec=0.2)
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    tc = node(nodes, "ShaderNodeTexCoord", (-1100, -300))
    fine = node(nodes, "ShaderNodeTexNoise", (-850, -200), Scale=scale, Detail=2.0)
    links.new(tc.outputs["Object"], fine.inputs["Vector"])
    folds = node(nodes, "ShaderNodeTexNoise", (-850, -450), Scale=14.0, Detail=2.0, Distortion=0.6)
    links.new(tc.outputs["Object"], folds.inputs["Vector"])
    bp1 = node(nodes, "ShaderNodeBump", (-500, -200), Strength=0.10, Distance=0.0006)
    links.new(fine.outputs["Fac"], bp1.inputs["Height"])
    bp2 = node(nodes, "ShaderNodeBump", (-300, -300), Strength=0.35, Distance=0.004)
    links.new(folds.outputs["Fac"], bp2.inputs["Height"])
    links.new(bp1.outputs["Normal"], bp2.inputs["Normal"])
    if rib:
        uv = node(nodes, "ShaderNodeTexWave", (-850, 0), Scale=scale, Distortion=0.0, Detail=0.0)
        uv.wave_profile = "SIN"
        links.new(tc.outputs["UV"], uv.inputs["Vector"])
        bp3 = node(nodes, "ShaderNodeBump", (-150, -300), Strength=0.3, Distance=0.001)
        links.new(uv.outputs["Fac"], bp3.inputs["Height"])
        links.new(bp2.outputs["Normal"], bp3.inputs["Normal"])
        links.new(bp3.outputs["Normal"], b.inputs["Normal"])
    else:
        links.new(bp2.outputs["Normal"], b.inputs["Normal"])
    hsv = node(nodes, "ShaderNodeHueSaturation", (-350, 100))
    hsv.inputs["Color"].default_value = (*color, 1)
    vr = node(nodes, "ShaderNodeMapRange", (-600, 100))
    vr.inputs["To Min"].default_value = 0.88
    vr.inputs["To Max"].default_value = 1.1
    links.new(folds.outputs["Fac"], vr.inputs["Value"])
    links.new(vr.outputs["Result"], hsv.inputs["Value"])
    links.new(hsv.outputs["Color"], b.inputs["Base Color"])
    return m


def hair_material():
    """Sculpted designer-toy hair: a soft sheen and fine grooves that flow down from the crown."""
    m = principled("hair", (0.030, 0.018, 0.013), 0.38, sheen=0.5, sheen_rough=0.3, coat=0.3, coat_rough=0.22, spec=0.55)
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    tc = node(nodes, "ShaderNodeTexCoord", (-1300, -300))
    sub = node(nodes, "ShaderNodeVectorMath", (-1100, -300), operation="SUBTRACT")
    sub.inputs[1].default_value = tuple(HEAD_C)
    links.new(tc.outputs["Object"], sub.inputs[0])
    sep = node(nodes, "ShaderNodeSeparateXYZ", (-950, -300))
    links.new(sub.outputs[0], sep.inputs[0])
    at = node(nodes, "ShaderNodeMath", (-800, -300), operation="ARCTAN2")
    links.new(sep.outputs["X"], at.inputs[0])
    links.new(sep.outputs["Y"], at.inputs[1])
    nz = node(nodes, "ShaderNodeTexNoise", (-950, -550), Scale=30.0, Detail=2.0)
    links.new(sub.outputs[0], nz.inputs["Vector"])
    wob = node(nodes, "ShaderNodeMath", (-650, -450), operation="MULTIPLY_ADD")
    links.new(nz.outputs["Fac"], wob.inputs[0])
    wob.inputs[1].default_value = 0.25
    links.new(at.outputs[0], wob.inputs[2])
    k = node(nodes, "ShaderNodeMath", (-500, -300), operation="MULTIPLY")
    k.inputs[1].default_value = 34.0
    links.new(wob.outputs[0], k.inputs[0])
    sn = node(nodes, "ShaderNodeMath", (-350, -300), operation="SINE")
    links.new(k.outputs[0], sn.inputs[0])
    bp = node(nodes, "ShaderNodeBump", (-200, -300), Strength=0.25, Distance=0.0015)
    links.new(sn.outputs[0], bp.inputs["Height"])
    links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return m


# ---------------------------------------------------------------- armature
def build_armature(coll):
    arm = bpy.data.armatures.new("rig")
    ob = bpy.data.objects.new("rig", arm)
    link(ob, coll)
    bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.edit_bones

    def bone(name, head, tail, parent=None, roll_to=None, connect=False):
        b = eb.new(name)
        b.head, b.tail = Vector(head), Vector(tail)
        if roll_to is not None:
            b.align_roll(Vector(roll_to))
        if parent:
            b.parent = eb[parent]
            b.use_connect = connect
        return b

    bone("hips", HIPS, CHEST, roll_to=(0, -1, 0))
    bone("chest", CHEST, NECK, "hips", roll_to=(0, -1, 0), connect=True)
    bone("head", HEAD_BASE, HEAD_BASE + Vector((0, 0.01, 0.2)), "chest", roll_to=(0, -1, 0))
    rest = {}
    for side, sgn in (("R", 1), ("L", -1)):
        sh = Vector((sgn * SHOULDER_X, SHOULDER_Y, SHOULDER_Z))
        # rest pose: the arm reaches forward and down toward the laptop, elbow slightly bent and out
        wrist_rest = Vector((sgn * 0.12, 0.03, 0.80))
        d = (wrist_rest - sh).normalized()
        elbow = sh + d * UPPER + Vector((sgn * 0.035, -0.02, -0.04))
        wrist = elbow + (wrist_rest - elbow).normalized() * FORE
        up = Vector((0, 0, 1))
        bone(f"upper.{side}", sh, elbow, "chest", roll_to=up)
        bone(f"fore.{side}", elbow, wrist, f"upper.{side}", roll_to=up, connect=True)
        # hand frame at rest: fingers along the forearm, back of the hand up
        fy = (wrist - elbow).normalized()
        fz = (up - fy * up.dot(fy)).normalized()
        fx = fy.cross(fz)
        M = Matrix((fx, fy, fz)).transposed().to_4x4()
        M.translation = wrist
        if sgn < 0:  # left hand: mirror the local X so the thumb sits on the inside
            M = M @ Matrix.Scale(-1, 4, Vector((1, 0, 0)))
        rest[side] = M
        mid_knuckle = M @ Vector((0, 0.062, 0))
        bone(f"hand.{side}", wrist, mid_knuckle, f"fore.{side}", roll_to=M.to_3x3() @ Vector((0, 0, 1)), connect=True)
        for fname, (x, ky, lens, th) in FINGERS.items():
            p = Vector((x, ky, 0.002))
            parent = f"hand.{side}"
            for i, L in enumerate(lens):
                q = p + Vector((0, L, 0))
                bone(f"{fname}{i}.{side}", M @ p, M @ q, parent, roll_to=M.to_3x3() @ Vector((0, 0, 1)), connect=i > 0)
                parent = f"{fname}{i}.{side}"
                p = q
        tb, td = Vector(THUMB[0]), Vector(THUMB[1]).normalized()
        parent = f"hand.{side}"
        p = tb
        for i, L in enumerate((0.024, 0.021, 0.019)):
            dd = (td + Vector((0.0, 0.25 * i, 0.1 * i))).normalized()
            q = p + dd * L
            bone(f"thumb{i}.{side}", M @ p, M @ q, parent, roll_to=M.to_3x3() @ Vector((0, 0, 1)), connect=i > 0)
            parent = f"thumb{i}.{side}"
            p = q
    bpy.ops.object.mode_set(mode="OBJECT")
    return ob, rest


# ---------------------------------------------------------------- hands: a subdivision cage
def build_hand(coll, rig, side, M, skin):
    """Box-modelled hand in hand-local space (wrist at origin, fingers +Y, back of hand +Z, thumb toward -X), then placed by M."""
    bm = bmesh.new()
    dl = bm.verts.layers.deform.verify()
    groups = {}

    def gid(name):
        if name not in groups:
            groups[name] = len(groups)
        return groups[name]

    xs = [-0.0215, -0.0100, 0.0002, 0.0106, 0.0210]
    ys = [0.0, 0.028, 0.050]
    zt, zb = 0.0095, -0.0085
    V = {}
    for i, x in enumerate(xs):
        for j, y in enumerate(ys):
            # the knuckle row arches; the palm is a touch thicker under the thumb
            arch = -0.0018 * ((x / 0.021) ** 2)
            front_bulge = 0.0 if j < 2 else 0.001
            V[i, j, 1] = bm.verts.new((x * (0.92 if j == 0 else 1.0), y, zt + arch + front_bulge))
            V[i, j, 0] = bm.verts.new((x * (0.92 if j == 0 else 1.0), y, zb + (0.0015 if x < -0.01 and j < 2 else 0.0)))
    F = lambda *vs: bm.faces.new(vs)
    for i in range(4):
        for j in range(2):
            F(V[i, j, 1], V[i + 1, j, 1], V[i + 1, j + 1, 1], V[i, j + 1, 1])  # back of hand
            F(V[i, j + 1, 0], V[i + 1, j + 1, 0], V[i + 1, j, 0], V[i, j, 0])  # palm
    side_faces = {}
    for j in range(2):
        side_faces["thumb" if j == 0 else "x0_%d" % j] = F(V[0, j, 0], V[0, j, 1], V[0, j + 1, 1], V[0, j + 1, 0])
        F(V[4, j, 0], V[4, j + 1, 0], V[4, j + 1, 1], V[4, j, 1])
    front = [F(V[i, 2, 0], V[i + 1, 2, 0], V[i + 1, 2, 1], V[i, 2, 1]) for i in range(4)]
    back = [F(V[i + 1, 0, 0], V[i, 0, 0], V[i, 0, 1], V[i + 1, 0, 1]) for i in range(4)]
    bm.normal_update()
    for v in bm.verts:
        v[dl][gid(f"hand.{side}")] = 1.0

    def extrude_chain(face, steps, name_for_step):
        """Extrude a face through a list of (offset Vector, scale, bone weights dict)."""
        f = face
        for off, sc, weights in steps:
            r = bmesh.ops.extrude_discrete_faces(bm, faces=[f])
            f = r["faces"][0]
            c = f.calc_center_median()
            sxx, szz = sc if isinstance(sc, tuple) else (sc, sc)
            for v in f.verts:
                d = v.co - c
                v.co = c + Vector((d.x * sxx, d.y, d.z * szz)) + off
                for k in list(v[dl].keys()):
                    del v[dl][k]
                for bn, w in weights.items():
                    v[dl][gid(bn)] = w
        return f

    # wrist: extrude the back faces together into a rounded wrist that disappears in the cuff
    r = bmesh.ops.extrude_face_region(bm, geom=back)
    wv = [e for e in r["geom"] if isinstance(e, bmesh.types.BMVert)]
    for v in wv:
        v.co.y -= 0.030
        v.co.x *= 0.82
        v.co.z = v.co.z * 0.95 - 0.0005
        v[dl][gid(f"hand.{side}")] = 1.0
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(v in wv for v in f.verts)], context="FACES_ONLY")
    # fingers
    names = ["index", "middle", "ring", "pinky"]
    for i, fname in enumerate(names):
        x, ky, lens, th = FINGERS[fname]
        f = front[i]
        hb = f"hand.{side}"
        b0, b1, b2 = (f"{fname}{k}.{side}" for k in range(3))
        # shrink the base so fingers separate, set the knuckle forward position
        c = f.calc_center_median()
        tgt_y = ky - 0.004
        target_w = th
        cur_w = max(v.co.x for v in f.verts) - min(v.co.x for v in f.verts)
        cur_h = max(v.co.z for v in f.verts) - min(v.co.z for v in f.verts)
        steps = [
            (Vector((0, tgt_y - c.y + 0.002, 0.0005)), (target_w / cur_w, th * 1.08 / cur_h), {hb: 0.5, b0: 0.5}),
            (Vector((0, 0.005, 0)), 0.98, {b0: 1.0}),
            (Vector((0, lens[0] - 0.0085, 0)), 0.95, {b0: 1.0}),
            (Vector((0, 0.0035, 0)), 1.0, {b0: 0.5, b1: 0.5}),
            (Vector((0, 0.0035, 0)), 0.98, {b1: 1.0}),
            (Vector((0, lens[1] - 0.0075, 0)), 0.95, {b1: 1.0}),
            (Vector((0, 0.0035, 0)), 1.0, {b1: 0.5, b2: 0.5}),
            (Vector((0, 0.0035, 0)), 0.97, {b2: 1.0}),
            (Vector((0, lens[2] - 0.0085, -0.0003)), 0.92, {b2: 1.0}),
            (Vector((0, 0.0035, -0.0004)), 0.62, {b2: 1.0}),
        ]
        extrude_chain(f, steps, None)
    # thumb from the side face near the wrist
    tf = side_faces["thumb"]
    hb = f"hand.{side}"
    t0, t1, t2 = (f"thumb{k}.{side}" for k in range(3))
    d = Vector(THUMB[1]).normalized()
    steps = [
        (d * 0.008 + Vector((0, 0, -0.001)), 0.95, {hb: 0.6, t0: 0.4}),
        (d * 0.014, 0.92, {t0: 1.0}),
        (d * 0.004, 0.98, {t0: 0.5, t1: 0.5}),
        ((d + Vector((0, 0.25, 0.1))).normalized() * 0.015, 0.95, {t1: 1.0}),
        ((d + Vector((0, 0.5, 0.2))).normalized() * 0.004, 0.98, {t1: 0.5, t2: 0.5}),
        ((d + Vector((0, 0.5, 0.2))).normalized() * 0.012, 0.9, {t2: 1.0}),
        ((d + Vector((0, 0.5, 0.2))).normalized() * 0.0035, 0.62, {t2: 1.0}),
    ]
    extrude_chain(tf, steps, None)
    # place in the world rest pose
    for v in bm.verts:
        v.co = M @ v.co
    bm.normal_update()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(f"hand.{side}", bm, skin, coll=coll)
    for name, idx in sorted(groups.items(), key=lambda kv: kv[1]):
        ob.vertex_groups.new(name=name)
    ob.parent = rig
    add_mod(ob, "ARMATURE", object=rig)
    subsurf(ob, 2, 3)
    return ob


# ---------------------------------------------------------------- sleeves
def build_sleeve(coll, rig, side, sgn, fabric, cuff_mat):
    """A fleece sleeve: soft folds that bunch above the cuff and at the elbow, and a ribbed cuff the hand comes out of."""
    pb = rig.data.bones
    sh, el, wr = pb[f"upper.{side}"].head_local, pb[f"upper.{side}"].tail_local, pb[f"fore.{side}"].tail_local
    n = 32
    plan = []  # (point, radius, weights, fold amount, rib)
    steps = 26
    for i in range(steps + 1):
        u = i / steps  # 0 shoulder .. 1 top of the cuff
        p = sh.lerp(el, u / 0.5) if u <= 0.5 else el.lerp(wr, (u - 0.5) / 0.5 * 0.86)
        r = lerp(0.049, 0.043, u / 0.5) if u <= 0.5 else lerp(0.043, 0.038, (u - 0.5) / 0.5)
        wf = clamp((u - 0.42) / 0.16)
        w = {f"upper.{side}": 1 - wf, f"fore.{side}": wf}
        fold = 0.035 + 0.06 * math.exp(-((u - 0.5) / 0.08) ** 2) + 0.08 * math.exp(-((u - 0.88) / 0.08) ** 2)
        plan.append((p, r, w, fold, 0, u))
    for t, r in ((0.89, 0.0345), (0.93, 0.0335), (0.98, 0.0335), (1.03, 0.0335), (1.055, 0.031), (1.06, 0.027)):
        plan.append((el.lerp(wr, t), r, {f"fore.{side}": 1.0}, 0.0, 1, t))
    bm = bmesh.new()
    dl = bm.verts.layers.deform.verify()
    rings = []
    for i, (p, r, w, fold, rib, u) in enumerate(plan):
        nxt = plan[min(i + 1, len(plan) - 1)][0]
        prv = plan[max(i - 1, 0)][0]
        axis = (nxt - prv).normalized()
        pts = ellipse_ring(p, r, r * 0.96, n, z_axis=axis, x_axis=(1, 0, 0))
        ring = []
        for k, q in enumerate(pts):
            th = 2 * math.pi * k / n
            if rib:
                m = 1.0 + (0.045 if k % 2 == 0 else -0.03)
            else:  # diagonal folds plus rings of bunching
                m = 1.0 + fold * (0.55 * math.sin(2 * th + 18 * u + sgn) + 0.45 * math.sin(3 * th - 31 * u + 1.3)) + 0.02 * math.sin(5 * th + 7 * u)
            v = bm.verts.new(p + (q - p) * m)
            for bn, ww in w.items():
                if ww > 0:
                    v[dl][0 if bn.startswith("upper") else 1] = ww
            ring.append(v)
        rings.append(ring)
    for a_, b_ in zip(rings, rings[1:]):
        for k in range(n):
            bm.faces.new((a_[k], a_[(k + 1) % n], b_[(k + 1) % n], b_[k]))
    c = bm.verts.new(sum((v.co for v in rings[0]), Vector()) / n)
    c[dl][0] = 1.0
    for k in range(n):
        bm.faces.new((rings[0][(k + 1) % n], rings[0][k], c))
    last = rings[-1]
    inner = []
    for v in last:
        q = bm.verts.new(v.co + (sum((u_.co for u_ in last), Vector()) / n - v.co) * 0.18 + (wr - el).normalized() * -0.012)
        q[dl][1] = 1.0
        inner.append(q)
    for k in range(n):
        bm.faces.new((last[k], last[(k + 1) % n], inner[(k + 1) % n], inner[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(f"sleeve.{side}", bm, [fabric, cuff_mat], coll=coll)
    cuff_start = steps + 1
    for poly in ob.data.polygons:
        if min(poly.vertices) // n >= cuff_start or (min(poly.vertices) >= len(plan) * n):
            poly.material_index = 1
    ob.vertex_groups.new(name=f"upper.{side}")
    ob.vertex_groups.new(name=f"fore.{side}")
    ob.parent = rig
    add_mod(ob, "ARMATURE", object=rig)
    subsurf(ob, 2)
    return ob


# ---------------------------------------------------------------- body, hood, head, hair
def build_body(coll, rig, fabric):
    secs = []
    plan = [  # z, half width, half depth, y offset, squarish
        (0.50, 0.150, 0.120, 0.0, 0.2),
        (0.62, 0.160, 0.118, 0.0, 0.25),
        (0.76, 0.172, 0.122, 0.005, 0.3),
        (0.88, 0.186, 0.120, 0.01, 0.35),
        (0.95, 0.195, 0.110, 0.012, 0.45),
        (0.995, 0.170, 0.096, 0.014, 0.4),
        (1.025, 0.115, 0.080, 0.016, 0.2),
        (1.045, 0.062, 0.060, 0.02, 0.0),
    ]
    for z, w, d, yo, sq in plan:
        secs.append(ellipse_ring((0, -0.37 + yo, z), w, d, 32, squarish=sq))
    ob = loft("hoodie", secs, fabric, coll=coll)
    ob.parent = rig
    ob.parent_type = "BONE"
    ob.parent_bone = "chest"
    _keep_world(ob, rig, "chest")
    subsurf(ob, 2)
    # hood: a soft roll around the back of the neck, bigger at the back
    hood_secs = []
    path_n = 28
    for i in range(path_n):
        a = 2 * math.pi * i / path_n
        back = 0.5 - 0.5 * math.cos(a - math.pi / 2 - math.pi)  # 1 at the back (-y)
        back = max(0.0, -math.sin(a)) if True else back
        cx = 0.105 * math.cos(a)
        cy = -0.355 + 0.085 * math.sin(a) - 0.035 * back
        cz = 1.03 + 0.05 * back
        r = 0.026 + 0.034 * back
        hood_secs.append((Vector((cx, cy, cz)), r, a))
    bm = bmesh.new()
    rings = []
    for i, (c, r, a) in enumerate(hood_secs):
        tangent = Vector((-math.sin(a), math.cos(a), 0))
        rings.append([bm.verts.new(p) for p in ellipse_ring(c, r, r * 0.75, 16, z_axis=tangent, x_axis=(math.cos(a), math.sin(a), 0))])
    for i in range(path_n):
        a_, b_ = rings[i], rings[(i + 1) % path_n]
        for k in range(16):
            bm.faces.new((a_[k], a_[(k + 1) % 16], b_[(k + 1) % 16], b_[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    hood = mesh_obj("hood", bm, fabric, coll=coll)
    hood.parent = rig
    hood.parent_type = "BONE"
    hood.parent_bone = "chest"
    _keep_world(hood, rig, "chest")
    subsurf(hood, 2)
    # drawstrings
    for sgn in (1, -1):
        cu = bpy.data.curves.new("string", "CURVE")
        cu.dimensions = "3D"
        cu.bevel_depth = 0.0028
        sp = cu.splines.new("POLY")
        pts = [(sgn * 0.04, -0.27, 1.02), (sgn * 0.045, -0.255, 0.96), (sgn * 0.043, -0.25, 0.90)]
        sp.points.add(len(pts) - 1)
        for i, p in enumerate(pts):
            sp.points[i].co = (*p, 1)
        so = bpy.data.objects.new("drawstring", cu)
        so.data.materials.append(principled("string", (0.85, 0.80, 0.72), 0.8, sheen=0.5))
        link(so, coll)
        so.parent = rig
        so.parent_type = "BONE"
        so.parent_bone = "chest"
        _keep_world(so, rig, "chest")
    return ob


def _keep_world(ob, rig, bone_name):
    """Bone-parent without moving: set the parent inverse to the bone's rest matrix (tail-based)."""
    bpy.context.view_layer.update()
    b = rig.pose.bones[bone_name]
    m = rig.matrix_world @ b.matrix @ Matrix.Translation(Vector((0, b.length, 0)))
    ob.matrix_parent_inverse = m.inverted()


def head_shape(v, r=(0.122, 0.128, 0.142)):
    """Deform a unit-sphere point into a soft, appealing head. Face looks toward +Y."""
    x, y, z = v
    X, Y, Z = x * r[0], y * r[1], z * r[2]
    # fuller back of the skull, softer jaw
    if y < 0:
        Y *= 1.06
    if z < 0:
        k = (-z) ** 1.6
        X *= 1 - 0.20 * k
        Y *= 1 - 0.10 * k * (1 if y < 0 else 0.4)
        Z *= 1.0 + 0.05 * k
    # cheeks: a little puff at the front-lower sides
    cheek = math.exp(-((y - 0.55) ** 2) / 0.08 - ((z + 0.25) ** 2) / 0.06) * (abs(x) > 0.3)
    X *= 1 + 0.06 * cheek
    return Vector((X, Y, Z))


def build_head(coll, rig, skin, hair_m):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=1.0)
    for v in bm.verts:
        v.co = head_shape(v.co) + HEAD_C
    head = mesh_obj("head", bm, skin, coll=coll)
    subsurf(head, 1, 2)
    parts = [head]
    neck = uv_sphere("neck", 0.05, HEAD_C + Vector((0, -0.005, -0.12)), (1.0, 0.95, 1.4), skin, 24, 12, coll)
    parts.append(neck)
    # nose: a soft button
    nose = uv_sphere("nose", 0.017, HEAD_C + Vector((0, 0.126, -0.02)), (1.0, 0.9, 1.05), skin, 24, 12, coll)
    parts.append(nose)
    # ears
    for sgn in (1, -1):
        ear = uv_sphere("ear", 0.025, HEAD_C + Vector((sgn * 0.118, -0.012, -0.005)), (0.35, 0.75, 1.0), skin, 24, 12, coll)
        ear.rotation_euler = (0, sgn * 0.25, 0)
        inner = uv_sphere("ear_in", 0.015, HEAD_C + Vector((sgn * 0.126, -0.006, -0.004)), (0.25, 0.65, 0.95), principled("ear_in", (0.62, 0.33, 0.25), 0.5, sss=0.3), 16, 8, coll)
        parts += [ear, inner]
    # eyes: glossy, dark iris, a bright catchlight
    eye_w = principled("eye_white", (0.85, 0.84, 0.80), 0.15, coat=1.0, coat_rough=0.02)
    iris = principled("iris", (0.03, 0.018, 0.012), 0.1, coat=1.0, coat_rough=0.0)
    brow_m = principled("brow", (0.03, 0.018, 0.012), 0.6)
    for sgn in (1, -1):
        c = HEAD_C + Vector((sgn * 0.046, 0.108, 0.012))
        e = uv_sphere("eye", 0.019, c, (1, 0.7, 1.05), eye_w, 24, 12, coll)
        ir = uv_sphere("iris", 0.0125, c + Vector((sgn * 0.002, 0.012, 0.0)), (1, 0.5, 1.1), iris, 24, 12, coll)
        lid = uv_sphere("lid", 0.0205, c + Vector((0, -0.001, 0.004)), (1.05, 0.75, 0.75), skin, 24, 12, coll)
        brow = uv_sphere("brow", 0.018, c + Vector((sgn * 0.002, 0.008, 0.034)), (1.2, 0.35, 0.28), brow_m, 16, 8, coll)
        brow.rotation_euler = (0.2, 0, sgn * -0.12)
        parts += [e, ir, lid, brow]
    # hair: sculpted locks from the crown
    parts += build_hair(coll, hair_m)
    for p in parts:
        p.parent = rig
        p.parent_type = "BONE"
        p.parent_bone = "head"
        _keep_world(p, rig, "head")
    return head


def build_hair(coll, mat):
    """A grooved hair cap plus flat, overlapping locks that lie on the head: chunky and readable, like a vinyl toy."""
    rnd = random.Random(11)
    r = (0.122, 0.128, 0.142)

    def surf(theta, phi, lift=1.0):
        d = Vector((math.sin(theta) * math.sin(phi), math.sin(theta) * math.cos(phi), math.cos(theta)))
        return head_shape(d, (r[0] * lift, r[1] * lift, r[2] * lift)) + HEAD_C

    objs = []
    # cap
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=1.0)
    rm = []
    for v in bm.verts:
        d = v.co.normalized()
        theta = math.acos(max(-1, min(1, d.z)))
        phi = math.atan2(d.x, d.y)
        a = abs(phi)
        if a < math.radians(60):
            limit = math.radians(58 + 6 * (a / math.radians(60)))
        elif a < math.radians(105):
            limit = math.radians(64 + 34 * (a - math.radians(60)) / math.radians(45))
        else:
            limit = math.radians(98 + 14 * (a - math.radians(105)) / math.radians(75))
        if theta > limit:
            rm.append(v)
        v.co = head_shape(d, (r[0] * 1.045, r[1] * 1.045, r[2] * 1.04)) + HEAD_C
    bmesh.ops.delete(bm, geom=rm, context="VERTS")
    cap = mesh_obj("hair_cap", bm, mat, coll=coll)
    add_mod(cap, "SOLIDIFY", thickness=0.006, offset=-1)
    subsurf(cap, 1, 2)
    objs.append(cap)
    # locks: (azimuth start, azimuth end, theta start, theta end, width, height above scalp)
    plan = []
    for k in range(18):  # back and sides, from the crown down to the nape
        p0 = math.radians(95 + k * 170 / 17) * (1 if k % 2 else -1) if False else math.radians(80 + k * 200 / 17)
        end = math.radians(100 + 14 * math.sin(math.radians((k / 17) * 180)))
        plan.append((p0, p0 + rnd.uniform(-0.12, 0.12), math.radians(14), end, rnd.uniform(0.026, 0.034), rnd.uniform(1.06, 1.09)))
    for k in range(9):  # top, swept toward the face and to his right
        p0 = math.radians(-60 + k * 120 / 8)
        plan.append((p0 * 0.4 + 0.25, p0 + 0.35 + rnd.uniform(-0.05, 0.05), math.radians(8), math.radians(60 + 8 * abs(math.sin(k))), rnd.uniform(0.03, 0.038), 1.10))
    for idx, (ph0, ph1, th0, th1, wdt, lift) in enumerate(plan):
        n = 12
        rings = []
        for i in range(n):
            t = i / (n - 1)
            th = lerp(th0, th1, t)
            ph = lerp(ph0, ph1, smooth(t))
            lf = lift + 0.035 * math.sin(math.pi * t) * (1 - t) + (0.03 * ((t - 0.85) / 0.15) if t > 0.85 else 0)
            c = surf(th, ph, lf)
            c2 = surf(min(th + 0.01, math.pi), ph + (ph1 - ph0) * 0.01, lf)
            tangent = (c2 - c).normalized()
            normal = (c - HEAD_C).normalized()
            lateral = tangent.cross(normal).normalized()
            w = wdt * (0.55 + 0.45 * math.sin(math.pi * min(1, t * 1.6 + 0.1))) * (1 - 0.85 * t ** 2.2)
            h = 0.0075 * (1 - 0.7 * t)
            rings.append(ellipse_ring(c - normal * h * 0.3, max(w, 0.0015), h, 10, z_axis=tangent, x_axis=lateral))
        ob = loft(f"lock{idx}", rings, mat, coll=coll)
        subsurf(ob, 1, 2)
        objs.append(ob)
    return objs


# ---------------------------------------------------------------- build + animate
def build(coll, lap, TL, lid_angle):
    rig, rest = build_armature(coll)
    skin = skin_material()
    fabric = fabric_material("hoodie_fleece", (0.030, 0.080, 0.078))
    cuff = fabric_material("hoodie_rib", (0.024, 0.064, 0.062), scale=60.0)
    hair_m = hair_material()
    hands = {s: build_hand(coll, rig, s, rest[s], skin) for s in ("R", "L")}
    sleeves = {s: build_sleeve(coll, rig, s, 1 if s == "R" else -1, fabric, cuff) for s in ("R", "L")}
    build_body(coll, rig, fabric)
    build_head(coll, rig, skin, hair_m)
    ctl = setup_ik(coll, rig)
    anim = Animator(rig, ctl, rest, lap, TL, lid_angle)
    return dict(rig=rig, animate=anim.run, hands=hands, ctl=ctl, anim=anim)


def setup_ik(coll, rig):
    ctl = {}
    for side, sgn in (("R", 1), ("L", -1)):
        tgt = bpy.data.objects.new(f"ik.{side}", None)
        pole = bpy.data.objects.new(f"pole.{side}", None)
        hand = bpy.data.objects.new(f"handctl.{side}", None)
        for o in (tgt, pole, hand):
            link(o, coll)
            o.rotation_mode = "QUATERNION"
        pole.location = (sgn * 0.42, -0.30, 0.20)
        pole.parent = None
        pf = rig.pose.bones[f"fore.{side}"]
        c = pf.constraints.new("IK")
        c.target = tgt
        c.pole_target = pole
        c.pole_angle = math.radians(-90 if sgn > 0 else -90)
        c.chain_count = 2
        c.use_tail = True
        ph = rig.pose.bones[f"hand.{side}"]
        cr = ph.constraints.new("COPY_ROTATION")
        cr.target = hand
        ctl[side] = dict(ik=tgt, pole=pole, hand=hand)
    return ctl


class Animator:
    """Keys the character every frame: reach, grip, lift, release, hands to the keyboard; torso lean; head."""

    def __init__(self, rig, ctl, rest, lap, TL, lid_angle):
        self.rig, self.ctl, self.rest, self.lap, self.TL, self.lid_angle = rig, ctl, rest, lap, TL, lid_angle

    def edge_point(self, f, x, inset=0.004, under=0.0016):
        """World point at the lid's front edge (x across), slightly under its inner face."""
        th = math.radians(self.lid_angle(f))
        hx, hy, hz = self.lap["hinge"]
        L = self.lap["lid_len"]
        local = Vector((x, -L + inset, -under))
        R = Matrix.Rotation(-th, 3, "X")
        return Vector((hx, hy, hz)) + R @ local

    def hand_frame(self, yaw, pitch, roll, sgn):
        """Hand orientation (X lateral, Y fingers, Z back of hand) for the right hand; mirrored for the left."""
        q = Quaternion((0, 0, 1), sgn * yaw) @ Quaternion((1, 0, 0), pitch) @ Quaternion((0, 1, 0), sgn * roll)
        return q

    def run(self):
        TL, rig = self.TL, self.rig
        N = TL["frames"]
        L = TL["lid"]
        g, rel = L["grip"], L["release"]
        top = self.lap["top"]
        fy = self.lap["front_y"]
        tip = Vector((0.0, 0.083, -0.012))  # fingertip offset from the wrist (hand space) when gently curled
        for side, sgn in (("R", 1), ("L", -1)):
            lag = 0 if side == "R" else 3
            c = self.ctl[side]
            gx = sgn * 0.095
            for f in range(-2, N + 3):
                ff = f - lag
                # poses: (wrist position, hand rotation, finger curl, thumb curl)
                rest_w = Vector((sgn * 0.16, -0.155, env.DESK_Z + 0.024))
                rest_q = self.hand_frame(math.radians(-22), math.radians(-6), math.radians(8), sgn)
                # grip at the closed lid's front edge
                th = self.lid_angle(min(max(f, g), rel))
                beta = math.radians(th) * 0.86
                grip_q = Quaternion((1, 0, 0), beta) @ self.hand_frame(math.radians(-8), math.radians(-14), math.radians(4), sgn)
                gp = self.edge_point(min(max(f, g), rel), gx)
                grip_w = gp - grip_q @ Vector((tip.x * sgn, tip.y, tip.z))
                # after release: wrists rest on the palm rest, fingers over the keys
                kb_w = Vector((sgn * 0.083, fy + 0.018, top + 0.013))
                kb_q = self.hand_frame(math.radians(-12), math.radians(-9), math.radians(10), sgn)
                if ff < 6:
                    w, q, curl = rest_w, rest_q, 0.32
                elif ff < g:
                    k = ease_in_out(seg(ff, 6, g), 2.0)
                    w = rest_w.lerp(grip_w, k) + Vector((0, 0, 0.045 * math.sin(math.pi * k)))  # an arc up and over
                    q = rest_q.slerp(grip_q, ease_in_out(seg(ff, 8, g), 2.0))
                    curl = lerp(0.32, 0.12, smooth(seg(ff, 6, 16))) if ff < 20 else lerp(0.12, 0.55, smooth(seg(ff, 20, g)))
                elif f <= rel:
                    w, q, curl = grip_w, grip_q, 0.55
                else:
                    k = ease_in_out(seg(f, rel, rel + 22), 2.0)
                    last_w = self.edge_point(rel, gx) - grip_q @ Vector((tip.x * sgn, tip.y, tip.z))
                    # follow-through: the hand drifts back as the lid swings on, then settles on the keyboard
                    lift = Vector((0, -0.02, 0.035)) * math.sin(math.pi * k)
                    w = last_w.lerp(kb_w, k) + lift
                    q = grip_q.slerp(kb_q, k)
                    curl = lerp(0.55, 0.42, k)
                    if f > rel + 40:  # a few small taps on the keys
                        tap = max(0.0, math.sin((f - rel - 40) * 0.9 + (0 if sgn > 0 else 1.7))) ** 6
                        curl += 0.12 * tap
                c["ik"].location = w
                c["ik"].keyframe_insert("location", frame=f)
                c["hand"].rotation_quaternion = q
                c["hand"].keyframe_insert("rotation_quaternion", frame=f)
                self.key_fingers(side, f, curl)
        # torso leans in for the lift, settles back; the head follows the lid then looks up at the screen
        hips, chest, head = rig.pose.bones["hips"], rig.pose.bones["chest"], rig.pose.bones["head"]
        S = TL["screen"]
        for pbn in (hips, chest, head):
            pbn.rotation_mode = "XYZ"
        for f in range(-2, N + 3):
            lean = smooth(seg(f, 4, g + 4)) * (1 - 0.55 * smooth(seg(f, rel, rel + 30)))
            chest.rotation_euler = (math.radians(9 * lean), 0, math.radians(-2 * lean))
            hips.rotation_euler = (math.radians(4 * lean), 0, 0)
            look_up = smooth(seg(f, g, rel + 10))
            curious = smooth(seg(f, S["birds"][0], S["birds"][0] + 25))
            head.rotation_euler = (math.radians(-14 + 9 * look_up - 3 * curious), math.radians(4 * curious), math.radians(-3 + 6 * curious))
            for pbn in (hips, chest, head):
                pbn.keyframe_insert("rotation_euler", frame=f)

    def key_fingers(self, side, f, curl):
        rig = self.rig
        for fname in FINGERS:
            spread = {"index": -0.05, "middle": 0.0, "ring": 0.05, "pinky": 0.1}[fname]
            extra = {"index": -0.06, "middle": 0.0, "ring": 0.05, "pinky": 0.1}[fname]
            for i in range(3):
                pb = rig.pose.bones[f"{fname}{i}.{side}"]
                pb.rotation_mode = "XYZ"
                a = (curl + extra) * (1.0, 1.15, 0.8)[i]
                pb.rotation_euler = (-a, 0, (spread * (1 if side == "R" else -1)) if i == 0 else 0)
                pb.keyframe_insert("rotation_euler", frame=f)
        for i in range(3):
            pb = rig.pose.bones[f"thumb{i}.{side}"]
            pb.rotation_mode = "XYZ"
            pb.rotation_euler = (-(0.15 + 0.3 * curl) * (0.5, 1.0, 0.8)[i], 0, 0)
            pb.keyframe_insert("rotation_euler", frame=f)
