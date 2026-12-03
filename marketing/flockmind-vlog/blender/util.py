"""Small helpers shared by the Flockmind 3D scene: meshes, materials, keyframes, easing."""
import math

import bmesh
import bpy
from mathutils import Vector


# ---------------------------------------------------------------- easing
def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def seg(t, a, b):
    return clamp((t - a) / (b - a))


def lerp(a, b, k):
    return a + (b - a) * k


def smooth(k):  # smoothstep
    k = clamp(k)
    return k * k * (3 - 2 * k)


def smoother(k):
    k = clamp(k)
    return k * k * k * (k * (k * 6 - 15) + 10)


def ease_in_out(k, p=2.4):
    k = clamp(k)
    return k ** p / (k ** p + (1 - k) ** p) if 0 < k < 1 else k


def ease_out(k, p=3):
    return 1 - (1 - clamp(k)) ** p


def ease_in(k, p=2):
    return clamp(k) ** p


def vlerp(a, b, k):
    return Vector(a).lerp(Vector(b), k)


# ---------------------------------------------------------------- objects
def link(obj, coll=None):
    (coll or bpy.context.scene.collection).objects.link(obj)
    return obj


def mesh_obj(name, bm, mat=None, smooth_shade=True, coll=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    if smooth_shade:
        for p in me.polygons:
            p.use_smooth = True
    ob = bpy.data.objects.new(name, me)
    if mat:
        if isinstance(mat, (list, tuple)):
            for m in mat:
                me.materials.append(m)
        else:
            me.materials.append(mat)
    return link(ob, coll)


def add_mod(ob, kind, **kw):
    m = ob.modifiers.new(kind.lower(), kind)
    for k, v in kw.items():
        setattr(m, k, v)
    return m


def subsurf(ob, levels=2, render=None):
    return add_mod(ob, "SUBSURF", levels=levels, render_levels=render if render is not None else levels)


def rounded_rect_pts(w, d, r, seg_n=8):
    """Points of a rounded rectangle (centered), counter-clockwise."""
    pts = []
    corners = [(w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)]
    for cx, cy, a0 in corners:
        for i in range(seg_n + 1):
            a = math.radians(a0 + 90 * i / seg_n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def rounded_slab(name, w, d, t, r, bevel=0.0015, mat=None, z0=0.0, seg_n=10, bevel_segs=4, coll=None):
    """A slab with rounded corners in plan and softly rounded top/bottom rims. Bottom at z0."""
    bm = bmesh.new()
    vs = [bm.verts.new((x, y, z0)) for x, y in rounded_rect_pts(w, d, r, seg_n)]
    f = bm.faces.new(vs)
    ext = bmesh.ops.extrude_face_region(bm, geom=[f])
    top = [e for e in ext["geom"] if isinstance(e, bmesh.types.BMVert)]
    for v in top:
        v.co.z += t
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = mesh_obj(name, bm, mat, coll=coll)
    if bevel > 0:
        add_mod(ob, "BEVEL", width=bevel, segments=bevel_segs, limit_method="ANGLE", angle_limit=math.radians(50))
    add_mod(ob, "WEIGHTED_NORMAL", keep_sharp=True)
    return ob


def box(name, size, loc=(0, 0, 0), mat=None, bevel=0.0, segs=3, coll=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co = Vector((v.co.x * size[0], v.co.y * size[1], v.co.z * size[2])) + Vector(loc)
    ob = mesh_obj(name, bm, mat, coll=coll)
    if bevel > 0:
        add_mod(ob, "BEVEL", width=bevel, segments=segs, limit_method="ANGLE")
        add_mod(ob, "WEIGHTED_NORMAL", keep_sharp=True)
    return ob


def uv_sphere(name, r=1.0, loc=(0, 0, 0), scale=(1, 1, 1), mat=None, segs=48, rings=24, coll=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=segs, v_segments=rings, radius=r)
    for v in bm.verts:
        v.co = Vector((v.co.x * scale[0], v.co.y * scale[1], v.co.z * scale[2])) + Vector(loc)
    return mesh_obj(name, bm, mat, coll=coll)


def cylinder(name, r, h, loc=(0, 0, 0), mat=None, segs=48, axis="Z", cap=True, coll=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=cap, segments=segs, radius1=r, radius2=r, depth=h)
    for v in bm.verts:
        x, y, z = v.co
        if axis == "X":
            v.co = Vector((z, y, -x))
        elif axis == "Y":
            v.co = Vector((x, z, -y))
        v.co += Vector(loc)
    return mesh_obj(name, bm, mat, coll=coll)


def lathe(name, profile, segs=64, mat=None, loc=(0, 0, 0), coll=None, cap_bottom=False):
    """Revolve a list of (radius, z) points around Z."""
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        ring = []
        for i in range(segs):
            a = 2 * math.pi * i / segs
            ring.append(bm.verts.new((loc[0] + r * math.cos(a), loc[1] + r * math.sin(a), loc[2] + z)))
        rings.append(ring)
    for a, b in zip(rings, rings[1:]):
        for i in range(segs):
            j = (i + 1) % segs
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if cap_bottom:
        bm.faces.new(list(reversed(rings[0])))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(name, bm, mat, coll=coll)


def loft(name, sections, mat=None, close_ends=True, coll=None):
    """Loft a list of closed rings (each a list of Vector, same count) into a tube."""
    bm = bmesh.new()
    rings = [[bm.verts.new(p) for p in ring] for ring in sections]
    n = len(sections[0])
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if close_ends:
        # fan caps around a center vertex: subdivision rounds them nicely
        for ring, flip in ((rings[0], True), (rings[-1], False)):
            c = bm.verts.new(sum((v.co for v in ring), Vector()) / len(ring))
            for i in range(n):
                j = (i + 1) % n
                f = (ring[i], ring[j], c) if not flip else (ring[j], ring[i], c)
                bm.faces.new(f)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return mesh_obj(name, bm, mat, coll=coll)


def ellipse_ring(center, rx, ry, n=24, z_axis=(0, 0, 1), x_axis=(1, 0, 0), squarish=0.0):
    """A ring of points around center in the plane spanned by x_axis and (z_axis x x_axis). squarish>0 flattens toward a rounded box."""
    c = Vector(center)
    zx = Vector(z_axis).normalized()
    xx = Vector(x_axis)
    xx = (xx - zx * xx.dot(zx)).normalized()
    yx = zx.cross(xx)
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        ca, sa = math.cos(a), math.sin(a)
        if squarish:  # superellipse: exponent < 1 pushes points toward the corners
            e = 1 / (1 + squarish)
            ca = math.copysign(abs(ca) ** e, ca)
            sa = math.copysign(abs(sa) ** e, sa)
        pts.append(c + xx * (rx * ca) + yx * (ry * sa))
    return pts


# ---------------------------------------------------------------- materials
def new_mat(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree.nodes, m.node_tree.links, m.node_tree.nodes["Principled BSDF"]


def principled(name, color, rough=0.5, metal=0.0, **kw):
    m, nodes, links, b = new_mat(name)
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    for k, v in kw.items():
        key = {"coat": "Coat Weight", "coat_rough": "Coat Roughness", "sheen": "Sheen Weight", "sheen_rough": "Sheen Roughness", "sheen_tint": "Sheen Tint",
               "sss": "Subsurface Weight", "sss_radius": "Subsurface Radius", "sss_scale": "Subsurface Scale", "spec": "Specular IOR Level",
               "emit": "Emission Color", "emit_strength": "Emission Strength", "alpha": "Alpha", "transmission": "Transmission Weight", "ior": "IOR",
               "aniso": "Anisotropic"}[k]
        inp = b.inputs[key]
        if isinstance(v, tuple) and len(v) == 3 and key in ("Emission Color", "Sheen Tint"):
            v = (*v, 1)
        inp.default_value = v
    return m


def node(nodes, kind, loc=(0, 0), **inputs):
    n = nodes.new(kind)
    n.location = loc
    for k, v in inputs.items():
        if k in n.inputs:
            n.inputs[k].default_value = v
        else:
            setattr(n, k, v)
    return n


def bump_noise(m, scale=200.0, strength=0.05, distance=0.001, detail=4.0, coords="Object"):
    """Add a fine noise bump to a principled material."""
    nodes, links = m.node_tree.nodes, m.node_tree.links
    b = nodes["Principled BSDF"]
    tc = node(nodes, "ShaderNodeTexCoord", (-900, -300))
    nz = node(nodes, "ShaderNodeTexNoise", (-700, -300), Scale=scale, Detail=detail)
    links.new(tc.outputs[coords], nz.inputs["Vector"])
    bp = node(nodes, "ShaderNodeBump", (-400, -300), Strength=strength, Distance=distance)
    links.new(nz.outputs["Fac"], bp.inputs["Height"])
    links.new(bp.outputs["Normal"], b.inputs["Normal"])
    return bp


# ---------------------------------------------------------------- keyframes
def key_value(socket_or_obj, path, frames_values, interp="LINEAR", index=-1):
    """Insert one keyframe per (frame, value)."""
    for f, v in frames_values:
        if index >= 0:
            getattr(socket_or_obj, path)[index] = v
        else:
            setattr(socket_or_obj, path, v)
        socket_or_obj.keyframe_insert(path, frame=f, index=index)
    set_interp(socket_or_obj, interp)


def set_interp(idblock_owner, interp="LINEAR"):
    ad = getattr(idblock_owner, "animation_data", None)
    if ad is None and hasattr(idblock_owner, "id_data"):
        ad = idblock_owner.id_data.animation_data
    if ad and ad.action:
        for fc in iter_fcurves(ad.action):
            for kp in fc.keyframe_points:
                kp.interpolation = interp


def iter_fcurves(action):
    if hasattr(action, "fcurves") and not hasattr(action, "layers"):
        yield from action.fcurves
        return
    try:
        for layer in action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    yield from bag.fcurves
    except AttributeError:
        yield from getattr(action, "fcurves", [])
