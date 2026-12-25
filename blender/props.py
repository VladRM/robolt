"""Procedural obstacles and props for TURBODOR -> public/models/props.glb

  blender -b -P blender/props.py

All coordinates in this file are glTF coordinates: X right, Y up, +Z toward the player.
"""
import bpy, bmesh, math, random, sys, os
from mathutils import Vector, Matrix

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "models", "props.glb")
TAU = math.tau

bpy.ops.wm.read_factory_settings(use_empty=True)


def lin(h):
    def c(v):
        v /= 255
        return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4
    return (c(int(h[0:2], 16)), c(int(h[2:4], 16)), c(int(h[4:6], 16)), 1)


# name: (colour, roughness, metallic, emission colour, emission strength)
MATS = {
    "stone": ("E9C9A0", .85, 0, None, 0),
    "stoneDark": ("B9855F", .9, 0, None, 0),
    "inlay": ("2FA9A0", .45, .1, "2FA9A0", .25),
    "gold": ("FFB52E", .32, .85, "FFB52E", .08),
    "basalt": ("3B2F45", .7, .05, None, 0),
    "lava": ("FF5A1F", .5, 0, "FF5A1F", 2.2),
    "coin": ("FFD23F", .28, .6, "FFC21F", .75),
    "leaf": ("7DB548", .85, 0, None, 0),
    "wood": ("9A6239", .8, 0, None, 0),
    "cloth": ("FF4B3E", .75, 0, None, 0),
    "ivory": ("FFF3DC", .6, 0, None, 0),
    "glow": ("FFE3A0", .4, 0, "FFB950", 3.0),
}


def mat(name):
    m = bpy.data.materials.get(name)
    if m:
        return m
    col, rough, metal, em, es = MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = lin(col)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if em:
        b.inputs["Emission Color"].default_value = lin(em)
        b.inputs["Emission Strength"].default_value = es
    m.diffuse_color = lin(col)
    return m


def B(p):  # glTF -> Blender
    return Vector((p[0], -p[2], p[1]))


parts = []
rng = random.Random(7)


def finish(bm, material, tint=1.0, smooth=True):
    """bm is in glTF coordinates; turn it into a part object."""
    bmesh.ops.transform(bm, matrix=Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))), verts=bm.verts)
    bm.normal_update()
    for f in bm.faces:
        f.smooth = smooth
    me = bpy.data.meshes.new("p")
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat(material))
    col = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    t = tint if isinstance(tint, (tuple, list)) else (tint, tint, tint)
    for d in col.data:
        d.color = (t[0], t[1], t[2], 1)
    ob = bpy.data.objects.new("p", me)
    bpy.context.collection.objects.link(ob)
    parts.append(ob)
    return ob


def rot(rx=0, ry=0, rz=0):
    return Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X") @ Matrix.Rotation(rz, 4, "Z")


def place(bm, c, r=(0, 0, 0)):
    bmesh.ops.transform(bm, matrix=Matrix.Translation(c) @ rot(*r), verts=bm.verts)


def bevel(bm, w, seg=1, angle=None):
    edges = bm.edges[:]
    if angle is not None:
        edges = [e for e in edges if len(e.link_faces) == 2 and e.calc_face_angle(0) > angle]
    if w > 0 and edges:
        bmesh.ops.bevel(bm, geom=edges, offset=w, segments=seg, affect="EDGES", profile=.5, clamp_overlap=True)


def box(m, c, s, bv=.05, jit=0.0, r=(0, 0, 0), tint=None, drop_bottom=False, taper=1.0, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    for v in bm.verts:
        k = taper if v.co.y > 0 else 1.0
        v.co.x *= s[0] * k
        v.co.y *= s[1]
        v.co.z *= s[2] * k
        if jit:
            v.co += Vector((rng.uniform(-jit, jit), rng.uniform(-jit, jit), rng.uniform(-jit, jit)))
    bevel(bm, bv)
    if drop_bottom:
        bm.normal_update()
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.normal.y < -.9], context="FACES_ONLY")
    place(bm, c, r)
    return finish(bm, m, tint if tint is not None else rng.uniform(.9, 1.0), smooth)


def cyl(m, c, r1, r2, h, n=10, bv=0.0, r=(0, 0, 0), tint=None, smooth=True, caps=True, jit=0.0):
    """Cylinder/cone along Y centred at c. r1 bottom, r2 top."""
    bm = bmesh.new()
    bot, top = [], []
    for i in range(n):
        a = TAU * (i + .5) / n
        j = 1 + rng.uniform(-jit, jit)
        bot.append(bm.verts.new((math.cos(a) * r1 * j, -h / 2, math.sin(a) * r1 * j)))
        if r2 > 0:
            top.append(bm.verts.new((math.cos(a) * r2 * j, h / 2, math.sin(a) * r2 * j)))
    if r2 <= 0:
        apex = bm.verts.new((0, h / 2, 0))
    for i in range(n):
        k = (i + 1) % n
        bm.faces.new((bot[i], top[i], top[k], bot[k]) if r2 > 0 else (bot[i], apex, bot[k]))
    if caps:
        bm.faces.new(bot)
        if r2 > 0:
            bm.faces.new(top[::-1])
    bm.normal_update()
    bevel(bm, bv, 1, math.radians(50))
    place(bm, c, r)
    return finish(bm, m, tint if tint is not None else rng.uniform(.9, 1.0), smooth)


def ico(m, c, s, sub=2, jit=.15, tint=None, smooth=False, r=(0, 0, 0)):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    for v in bm.verts:
        v.co *= 1 + rng.uniform(-jit, jit)
        v.co.x *= s[0]
        v.co.y *= s[1]
        v.co.z *= s[2]
    place(bm, c, r)
    return finish(bm, m, tint if tint is not None else rng.uniform(.85, 1.0), smooth)


def poly(m, pts, z, depth, bv=0.0, tint=1.0, smooth=False, back=True):
    """Extrude an XY polygon (counter-clockwise seen from +Z) from z-depth to z."""
    bm = bmesh.new()
    fr = [bm.verts.new((x, y, z)) for x, y in pts]
    bk = [bm.verts.new((x, y, z - depth)) for x, y in pts]
    bm.faces.new(fr)
    if back:
        bm.faces.new(bk[::-1])
    n = len(pts)
    for i in range(n):
        k = (i + 1) % n
        bm.faces.new((fr[i], bk[i], bk[k], fr[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bevel(bm, bv, 1, math.radians(50))
    return finish(bm, m, tint, smooth)


def stroke(m, pts, z, widths, depth=.03, tint=1.0):
    """A zig-zag ribbon (crack / seam) on a front face."""
    if not isinstance(widths, (list, tuple)):
        widths = [widths] * len(pts)
    top, bot = [], []
    for i, (x, y) in enumerate(pts):
        a = Vector(pts[max(i - 1, 0)])
        b = Vector(pts[min(i + 1, len(pts) - 1)])
        d = (b - a).normalized()
        n = Vector((-d.y, d.x)) * widths[i] / 2
        top.append((x + n.x, y + n.y))
        bot.append((x - n.x, y - n.y))
    for i in range(len(pts) - 1):
        poly(m, [bot[i], bot[i + 1], top[i + 1], top[i]], z, depth, tint=tint, back=False)


def ring(m, c, R, rw, depth, n=24, a0=0, a1=TAU, tint=1.0, bv=0.0, seg_gap=0.0):
    """Annular sector in the XY plane, built as n blocks."""
    for i in range(n):
        u = a0 + (a1 - a0) * i / n + seg_gap
        v = a0 + (a1 - a0) * (i + 1) / n - seg_gap
        p = lambda a, rr: (c[0] + math.cos(a) * rr, c[1] + math.sin(a) * rr)
        poly(m, [p(u, R), p(u, R + rw), p(v, R + rw), p(v, R)], c[2] + depth / 2, depth, bv,
             tint=tint * (rng.uniform(.9, 1.0) if seg_gap else 1.0))


def star_pts(cx, cy, R, r, n=5):
    return [(cx + math.cos(math.pi / 2 + i * math.pi / n) * (R if i % 2 == 0 else r),
             cy + math.sin(math.pi / 2 + i * math.pi / n) * (R if i % 2 == 0 else r)) for i in range(n * 2)]


def done(name, grad=(None, None), low=.68, weighted=True):
    """Join parts into one object, bake the soft vertical gradient / under-side shade."""
    global parts
    bpy.ops.object.select_all(action="DESELECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    if len(parts) > 1:
        bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active
    ob.name = ob.data.name = name
    me = ob.data
    zs = [v.co.z for v in me.vertices]
    y0 = grad[0] if grad[0] is not None else min(zs)
    y1 = grad[1] if grad[1] is not None else max(zs)
    col = me.color_attributes["Color"]
    normals = [Vector(n.vector) for n in me.vertex_normals]
    for i, v in enumerate(me.vertices):
        t = min(1, max(0, (v.co.z - y0) / max(1e-5, y1 - y0)))
        t = t * t * (3 - 2 * t)
        k = low + (1 - low) * t
        k *= 1 - .18 * max(0, -normals[i].z)
        c = col.data[i].color
        col.data[i].color = (min(1, c[0] * k), min(1, c[1] * k), min(1, c[2] * k), 1)
    me.color_attributes.active_color_index = 0
    me.color_attributes.render_color_index = 0
    if weighted:
        mod = ob.modifiers.new("wn", "WEIGHTED_NORMAL")
        mod.keep_sharp = True
        mod.weight = 80
        bpy.ops.object.modifier_apply(modifier=mod.name)
    parts = []
    return ob


# ---------------------------------------------------------------- road
def road(name, emblem):
    global rng
    rng = random.Random(11)
    L = 7.92
    box("stoneDark", (0, -.35, 0), (7.56, .5, L), 0, tint=.85)
    # paving: three lanes, staggered blocks
    cuts = {0: [1.7, 2.1, 1.9], 1: [2.3, 1.5, 2.2], 2: [1.4, 2.0, 2.4]}
    for i, x in enumerate((-2.4, 0, 2.4)):
        z = -L / 2
        for d in cuts[i] + [L - sum(cuts[i])]:
            h = rng.uniform(0, .008)
            box("stone", (x, -.07 - h, z + d / 2), (2.28, .14, d - .03), .035, tint=rng.uniform(.9, .98), drop_bottom=True)
            z += d
    for sx in (-1, 1):
        x = sx * 1.2
        box("inlay", (x, -.075, 0), (.07, .1, L), 0, tint=.85, drop_bottom=True)
        z = -L / 2
        for d in (2.64, 2.64, 2.64):
            box("stoneDark", (sx * 3.675, -.072, z + d / 2), (.25, .144, d - .04), .035, tint=1.0, drop_bottom=True)
            z += d
    if emblem:
        ring("inlay", (0, 0, 0), .72, .13, .02, 24, tint=.95)
        ring("inlay", (0, 0, 0), .32, .07, .02, 16, tint=.95)
        # lay the XY rings flat onto the road
        flat = [p for p in parts if p.data.materials[0].name == "inlay"][2:]
        for p in flat:
            for v in p.data.vertices:
                x, gy, gz = v.co.x, v.co.z, -v.co.y
                v.co = B((x, -.006 + gz, -gy))
        for k in range(4):
            a = k * math.pi / 2
            box("inlay", (math.cos(a) * 1.02, -.006, math.sin(a) * 1.02), (.22, .02, .22), 0,
                r=(0, math.pi / 4 - a, 0), tint=.95, drop_bottom=True)
        box("gold", (0, -.004, 0), (.3, .02, .3), 0, r=(0, math.pi / 4, 0), tint=.9, drop_bottom=True)
    done(name, (-.6, -.1), .6)


def road_edge():
    global rng
    rng = random.Random(3)
    L = 7.92
    for i in range(4):
        z = -L / 2 + L / 4 * (i + .5)
        box("stoneDark", (0, .19, z), (.6, .38, L / 4 - .05), .06, .012)
        box("stone", (0, .41, z), (.7, .1, L / 4 - .07), .035, .006)
    for z in (-L / 2 + .17, 0, L / 2 - .17):
        box("gold", (0, .485, z), (.52, .09, .3), .035, tint=1.0)
        box("gold", (0, .53, z), (.2, .04, .14), .015, tint=1.0)
    done("road_edge", (0, .45), .72)


# ---------------------------------------------------------------- obstacles
def hurdle():
    global rng
    rng = random.Random(5)
    for sx in (-1, 1):
        box("basalt", (sx * .92, .09, 0), (.34, .18, .6), .05, .01)
        box("basalt", (sx * .98, .32, 0), (.24, .5, .54), .06, .012, tint=.9)
    box("basalt", (0, .33, 0), (1.84, .38, .46), .07, .012, tint=1.0)
    for i in range(6):
        x = -.72 + i * .288
        cyl("basalt", (x, .615, 0), .12, .045, .23, 6, .018, tint=1.0, smooth=False)
        cyl("lava", (x, .73, 0), .05, .03, .04, 6, tint=1.0, smooth=False)
    pts = [(-.9, .33), (-.66, .39), (-.45, .28), (-.2, .36), (.02, .27), (.27, .38), (.5, .3), (.72, .37), (.9, .31)]
    stroke("lava", pts, .252, .085, .04)
    box("lava", (0, .515, .215), (1.76, .045, .045), .012, tint=1.0)
    box("lava", (0, .15, .215), (1.56, .035, .035), .008, tint=.8)
    done("hurdle", (0, .7), .7)


def gate():
    global rng
    rng = random.Random(9)
    for sx in (-1, 1):
        box("basalt", (sx * 1.095, 1.6, 0), (.11, 3.2, .14), .025, tint=1.0)
        box("basalt", (sx * 1.09, 3.23, 0), (.12, .14, .2), .025, tint=1.0)
    # slab built from courses of chunky blocks
    box("basalt", (0, 2.2, -.02), (2.06, 1.6, .42), .08, .012, tint=.82)
    for x, w in ((-.62, .82), (.21, .8), (.83, .4)):
        box("basalt", (x, 2.72, .02), (w, .5, .48), .06, .014)
    for x, w in ((-.82, .4), (-.19, .82), (.63, .78)):
        box("basalt", (x, 1.82, .02), (w, .48, .48), .06, .014)
    box("basalt", (0, 3.14, 0), (2.26, .28, .54), .07, .012, tint=1.0)
    # glowing lower edge and teeth
    box("lava", (0, 1.39, .03), (2.04, .15, .52), .04, tint=1.0)
    for i in range(6):
        x = -.82 + i * .328
        cyl("basalt", (x, 1.19, .03), .02, .16, .28, 4, .012, tint=1.0, smooth=False)
        poly("lava", [(x - .045, 1.14), (x, 1.05), (x + .045, 1.14), (x, 1.2)], .14, .2)
    # downward chevrons: "slide under"
    for y in (2.5, 2.1):
        stroke("lava", [(-.45, y + .2), (0, y - .08), (.45, y + .2)], .29, .11, .05)
    done("gate", (1.05, 3.0), .75)


def pillar():
    global rng
    rng = random.Random(21)
    box("basalt", (0, .24, 0), (1.86, .48, 1.36), .1, .02, tint=.85)
    box("basalt", (-.02, 1.35, 0), (1.66, 1.78, 1.18), .14, .035, tint=1.0, taper=.95)
    box("basalt", (.05, 2.78, -.02), (1.52, 1.1, 1.08), .13, .04, tint=.93, taper=.94, r=(0, .06, .015))
    box("basalt", (-.04, 3.62, 0), (1.3, .66, .98), .12, .04, tint=1.0, taper=.8, r=(0, -.08, -.05))
    for x, y, h, a in ((-.34, 3.98, .42, .18), (.2, 3.92, .3, -.25)):
        cyl("basalt", (x, y, 0), .28, .05, h, 5, .03, r=(0, .4, a), tint=1.0, smooth=False)
    for sx, sz in ((-.72, .5), (.74, .45), (.6, -.5), (-.65, -.45)):
        ico("basalt", (sx, .48, sz), (.22, .34, .2), 1, .2, tint=.95)
    z = .615
    stroke("lava", [(-.1, .42), (.08, .9), (-.18, 1.35), (.06, 1.75), (-.04, 2.22)], z, [.05, .14, .16, .13, .05], .08)
    stroke("lava", [(-.18, 1.35), (-.5, 1.6), (-.66, 2.05)], z, [.11, .08, .02], .08)
    stroke("lava", [(.06, 1.75), (.42, 1.9), (.56, 1.62)], z, [.1, .07, .02], .08)
    stroke("lava", [(.12, 2.28), (-.02, 2.55), (.2, 2.82), (.08, 3.22)], .555, [.03, .09, .08, .02], .08)
    stroke("lava", [(-.02, 2.55), (-.34, 2.72), (-.42, 3.0)], .555, [.06, .05, .015], .08)
    # a big warning eye-rune
    poly("lava", [(-.42, 3.55), (-.04, 3.3), (.34, 3.55), (-.04, 3.8)], .545, .1)
    poly("basalt", [(-.11, 3.55), (-.04, 3.42), (.03, 3.55), (-.04, 3.68)], .565, .05, tint=.6)
    box("lava", (0, .48, .665), (1.5, .05, .04), .01, tint=.85)
    done("pillar", (0, 3.8), .68)


def orb():
    global rng
    rng = random.Random(1)
    # solid faceted coin with a raised star on both faces
    cyl("gold", (0, 0, 0), .275, .275, .09, 14, .022, r=(math.pi / 2, 0, 0), tint=(.95, .82, .7), smooth=False)
    pts = star_pts(0, 0, .215, .105)
    for side in (1, -1):
        bm = bmesh.new()
        vs = [bm.verts.new((x, y, .05 * side)) for x, y in pts]
        f = bm.verts.new((0, 0, .115 * side))
        for i in range(10):
            k = (i + 1) % 10
            bm.faces.new((vs[i], vs[k], f) if side > 0 else (vs[k], vs[i], f))
        finish(bm, "coin", 1.0, False)
    done("orb", (-.3, .3), .9, weighted=False)


# ---------------------------------------------------------------- environment
def arch():
    global rng
    rng = random.Random(31)
    D = 1.6
    spring = 2.0
    for sx in (-1, 1):
        x = sx * 6.3
        box("stone", (x, -3.6, 0), (1.3, 4.8, 1.3), .1, .03, tint=.72, taper=1.2)
        box("stone", (x, -.8, 0), (1.9, .8, 1.9), .1, .02, tint=.85)
        box("stone", (x, 0, 0), (2.0, .8, 1.95), .1, .02)
        for i, y in enumerate((.82, 1.66)):
            box("stone", (x, y, 0), (1.6, .8, D), .08, .025)
        box("inlay", (x, 1.24, 0), (1.66, .1, D + .06), .02, tint=.9)
    # voussoirs: inner radius 5.5
    n = 15
    for i in range(n):
        if i == n // 2:
            continue
        u, v = math.pi * i / n + .006, math.pi * (i + 1) / n - .006
        p = lambda a, r: (math.cos(a) * r, spring + math.sin(a) * r)
        ro = 7.05 + rng.uniform(-.08, .08)
        um = (u + v) / 2
        poly("stone", [p(u, 5.5), p(u, ro), p(um, ro + .02), p(v, ro), p(v, 5.5), p(um, 5.5)],
             D / 2 + rng.uniform(-.04, .04), D, .09, tint=rng.uniform(.86, 1.0), smooth=True)
    ring("inlay", (0, spring, D / 2 + .01), 5.95, .16, .08, 24, .02, math.pi - .02, tint=.95)
    # outer ruined course: surviving stretches that hug the voussoirs, asymmetric
    for i, th, k in ((1, .62, .0), (2, .55, .0), (3, .3, -.2), (9, .34, .15), (10, .6, .0), (13, .42, .1)):
        a = math.pi * (i + .5 + k) / n
        rr = 7.08 + th / 2
        box("stone", (math.cos(a) * rr, spring + math.sin(a) * rr, rng.uniform(-.08, .08)),
            (1.36 if not k else .9, th, D * .9), .11, .05, r=(0, 0, a - math.pi / 2), tint=rng.uniform(.8, .92))
    for sx in (-1, 1):
        box("stone", (sx * 6.3, spring + .06, 0), (1.95, .34, D + .25), .09, .012, tint=1.0)
    # rubble resting on the crown and piers
    for x, y, w in ((-2.6, 9.05, .7), (-1.9, 9.25, .42), (6.9, 2.45, .5), (-7.0, .55, .55)):
        box("stone", (x, y, .1), (w, w * .6, w * .8), .08, .06, r=(rng.uniform(-.3, .3), rng.uniform(-.6, .6), rng.uniform(-.35, .35)))
    # keystone
    poly("gold", [(-.55, spring + 5.5 - .12), (.55, spring + 5.5 - .12), (.85, spring + 7.45), (-.85, spring + 7.45)],
         D / 2 + .18, D + .36, .12, smooth=True)
    poly("inlay", star_pts(0, spring + 6.45, .55, .27, 4), D / 2 + .28, .14, .03)
    # banners
    for sx in (-1, 1):
        x = sx * 6.25
        cyl("gold", (x, 3.35, 1.12), .07, .07, 1.4, 8, r=(0, 0, math.pi / 2), tint=1.0)
        for ex in (-.72, .72):
            ico("gold", (x + ex, 3.35, 1.12), (.13, .13, .13), 1, 0, tint=1.0)
        for ex in (-.55, .55):
            box("gold", (x + ex, 3.35, .92), (.08, .08, .44), 0, tint=.8)
        poly("cloth", [(x - .65, 3.3), (x - .65, .5), (x, 1.0), (x + .65, .5), (x + .65, 3.3)], 1.17, .05, tint=1.0)
        poly("gold", star_pts(x, 2.35, .36, .17, 4), 1.2, .04)
        poly("gold", [(x - .65, 3.05), (x - .65, 2.93), (x + .65, 2.93), (x + .65, 3.05)], 1.19, .03)
    done("arch", (-6, 8), .7)


def column(name, H, broken):
    global rng
    rng = random.Random(41 if broken else 43)
    # foundation down into the clouds
    box("stoneDark", (0, -3.3, 0), (.9, 5.4, .9), .12, .06, tint=.75, taper=1.35)
    box("stoneDark", (0, -.55, 0), (1.34, .5, 1.34), .09, .02)
    box("stone", (0, 0.05, 0), (1.4, .7, 1.4), .1, .012)
    y = .4
    top = H - (0 if broken else .7)
    n = max(1, round((top - y) / 1.1))
    h = (top - y) / n
    for i in range(n):
        if broken and i == n - 1:
            bm = bmesh.new()
            vs, tv = [], []
            for k in range(10):
                a = TAU * k / 10
                vs.append(bm.verts.new((math.cos(a) * .54, y, math.sin(a) * .54)))
                tv.append(bm.verts.new((math.cos(a) * .53, y + h * (.45 + .55 * [.9, .82, .7, .5, .42, .34, .46, .62, .72, .86][k]), math.sin(a) * .53)))
            c = bm.verts.new((.05, y + h * .5, 0))
            for k in range(10):
                j = (k + 1) % 10
                bm.faces.new((vs[k], tv[k], tv[j], vs[j]))
                bm.faces.new((tv[k], c, tv[j]))
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
            bevel(bm, .045, 1, math.radians(40))
            finish(bm, "stone", .97, True)
        else:
            cyl("stone", (rng.uniform(-.02, .02), y + h / 2, rng.uniform(-.02, .02)), .57, .53, h - .04, 10, .05, jit=.015)
        if i % 2 == 0:
            cyl("inlay", (0, y + h * .08 + .05, 0), .6, .595, .1, 10, tint=.9)
        y += h
    if broken:
        box("stone", (.3, .52, .42), (.55, .32, .45), .07, .04, r=(.2, .5, .25))
        box("stone", (.12, y + .02, .06), (.42, .3, .4), .08, .05, r=(.15, .7, -.3), tint=.92)
        box("stoneDark", (-.42, .5, .4), (.34, .24, .3), .05, .03, r=(0, -.6, -.15))
    else:
        cyl("stoneDark", (0, H - .58, 0), .55, .68, .26, 10, .04)
        box("stone", (0, H - .24, 0), (1.4, .42, 1.4), .09, .012)
        box("inlay", (0, H - .24, .7), (.9, .12, .04), .01, tint=.95)
        cyl("stoneDark", (0, H - .015, 0), .3, .2, .03, 8)
    done(name, (-6, min(H, 4)), .6)


def slab_disc(m, outline, y_top, th, bv, tint):
    bm = bmesh.new()
    top = [bm.verts.new((x, y_top, z)) for x, z in outline]
    bot = [bm.verts.new((x * .93, y_top - th, z * .93)) for x, z in outline]
    bm.faces.new(top)
    bm.faces.new(bot[::-1])
    n = len(outline)
    for i in range(n):
        k = (i + 1) % n
        bm.faces.new((top[i], bot[i], bot[k], top[k]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bevel(bm, bv, 1, math.radians(50))
    return finish(bm, m, tint, True)


def island_base(rx, rz, depth, n=18):
    ang = [TAU * i / n for i in range(n)]
    rad = [rng.uniform(.86, 1.0) for _ in ang]
    out = [(math.cos(a) * rx * r, -math.sin(a) * rz * r) for a, r in zip(ang, rad)]
    slab_disc("leaf", out, 0, .55, .14, 1.0)
    slab_disc("stoneDark", [(x * .93, z * .93) for x, z in out], -.45, .6, .08, 1.0)
    # tapering rock
    bm = bmesh.new()
    levels = [(.9, -.95), (.78, -depth * .28), (.5, -depth * .52), (.34, -depth * .74)]
    rows = []
    for li, (s, y) in enumerate(levels):
        row = []
        for i, (x, z) in enumerate(out):
            j = 1 + (rng.uniform(-.17, .14) if li else 0)
            row.append(bm.verts.new((x * s * j + li * rx * .02, y + (rng.uniform(-.09, .07) * depth if li else 0), z * s * j)))
        rows.append(row)
    tip = bm.verts.new((rx * .12, -depth, 0))
    for a, b in zip(rows, rows[1:]):
        for i in range(n):
            k = (i + 1) % n
            bm.faces.new((a[i], b[i], b[k]))
            bm.faces.new((a[i], b[k], a[k]))
    for i in range(n):
        bm.faces.new((rows[-1][i], tip, rows[-1][(i + 1) % n]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    finish(bm, "stoneDark", .86, False)
    for y, s in ((-depth * .2, .84), (-depth * .45, .6)):
        slab_disc("stoneDark", [(x * s * rng.uniform(.95, 1.08) + rx * .02, z * s * rng.uniform(.95, 1.08)) for x, z in out],
                  y, depth * .055, .09, .68)
    # hanging chunks
    for _ in range(5):
        a = rng.uniform(0, TAU)
        x, z = math.cos(a) * rx * .6, math.sin(a) * rz * .6
        cyl("stoneDark", (x, -depth * rng.uniform(.3, .5), z), .02, rx * rng.uniform(.09, .15), depth * rng.uniform(.3, .45), 5,
            jit=.2, smooth=False)


def tree(x, z, s, pine=False):
    cyl("wood", (x, .6 * s, z), .2 * s, .13 * s, 1.3 * s, 6, smooth=False)
    if pine:
        for i, (r, y) in enumerate(((.95, 1.35), (.72, 1.95), (.46, 2.5))):
            cyl("leaf", (x, y * s, z), r * s, 0, .95 * s, 8, tint=(.34 + i * .07, .55 + i * .07, .52), smooth=False, jit=.08)
    else:
        t = rng.uniform(.55, .75)
        tint = (t, t * 1.12, t * .8) if rng.random() < .7 else (1.0, .72, .38)
        ico("leaf", (x, 1.75 * s, z), (.85 * s, .75 * s, .85 * s), 2, .1, tint=tint)
        ico("leaf", (x + .5 * s, 1.4 * s, z + .2 * s), (.5 * s, .45 * s, .5 * s), 1, .12, tint=tint)
        ico("leaf", (x - .35 * s, 2.25 * s, z + .15 * s), (.48 * s, .42 * s, .48 * s), 1, .12,
            tint=tuple(min(1, c * 1.2) for c in tint))


def ruin_post(x, z, h, cap=True):
    box("stone", (x, .12, z), (.7, .26, .7), .06, .02)
    cyl("stone", (x, h / 2 + .2, z), .25, .23, h, 8, .04)
    if cap:
        box("stone", (x, h + .3, z), (.68, .22, .68), .05, .02)


def bushes(rx, rz, k):
    for _ in range(k):
        a = rng.uniform(0, TAU)
        r = rng.uniform(.55, .8)
        s = rng.uniform(.25, .5)
        ico("leaf", (math.cos(a) * rx * r, s * .45, math.sin(a) * rz * r), (s, s * .7, s), 1, .15, tint=(.6, .72, .5))


def isle_a():
    global rng
    rng = random.Random(51)
    island_base(6.0, 4.6, 7.0)
    tree(-3.4, -.6, 1.35)
    tree(-1.7, -2.3, 1.0, True)
    tree(3.7, 1.0, 1.0)
    ruin_post(.2, -.8, 2.4)
    ruin_post(2.2, -.8, 2.4)
    box("stone", (1.2, 2.85, -.8), (2.9, .4, .6), .08, .03)
    box("stone", (.3, .2, 1.4), (.9, .4, .6), .08, .05, r=(0, .5, .1))
    bushes(6, 4.6, 7)
    done("isle_a", (-6, .5), .55)


def isle_b():
    global rng
    rng = random.Random(61)
    island_base(4.55, 3.8, 6.0, 15)
    tree(1.5, -.8, 1.2, True)
    tree(2.6, .8, .75, True)
    tree(-1.0, -1.2, 1.25)
    ruin_post(-2.3, .8, 1.7, False)
    ruin_post(-.7, 1.5, .8, False)
    ico("stoneDark", (.9, .2, 1.6), (.55, .4, .5), 1, .2)
    bushes(4.3, 3.6, 5)
    done("isle_b", (-5, .5), .55)


def isle_c():
    global rng
    rng = random.Random(71)
    island_base(8.0, 5.6, 9.0, 20)
    # windmill
    x, z = 1.6, -1.0
    cyl("stone", (x, 2.1, z), 1.35, .9, 4.2, 10, .08, tint=1.0, smooth=False)
    cyl("stoneDark", (x, .25, z), 1.55, 1.45, .5, 10, .08)
    cyl("wood", (x, 4.3, z), 1.2, 1.2, .25, 10, .05)
    cyl("wood", (x, 5.05, z), 1.15, 0, 1.3, 10, tint=1.0, smooth=False)
    box("wood", (x, .75, z + 1.27), (.65, 1.2, .14), .12, r=(-.1, 0, 0), tint=.7)
    box("wood", (x, 2.6, z + 1.08), (.42, .5, .12), .1, r=(-.1, 0, 0), tint=.6)
    hub = Vector((x, 3.9, z + 1.5))
    cyl("wood", (x, 3.9, z + 1.15), .16, .16, .8, 8, r=(math.pi / 2, 0, 0))
    ico("wood", hub, (.28, .28, .28), 1, 0, tint=.8)
    for k in range(4):
        a = k * math.pi / 2 + .5
        d = Vector((math.cos(a), math.sin(a), 0))
        pp = Vector((-d.y, d.x, 0))
        box("wood", hub + d * 1.55, (3.0, .12, .1), 0, r=(0, 0, a))
        box("stone", hub + d * 1.9 + pp * .36 + Vector((0, 0, -.02)), (2.1, .64, .05), .015, r=(0, 0, a), tint=1.0)
    tree(-3.2, -1.6, 1.5)
    tree(-5.4, .2, 1.1, True)
    tree(-2.0, -3.0, 1.1, True)
    tree(5.5, -.2, 1.2)
    ruin_post(-4.2, 2.4, 1.8)
    ruin_post(-2.4, 2.8, 1.0, False)
    for i in range(4):
        box("stone", (.2 - i * .55, .02, 1.3 + i * .75), (.7, .1, .55), .03, .04, r=(0, -.6, 0))
    bushes(8, 5.6, 9)
    done("isle_c", (-7, .8), .55)


def lantern():
    global rng
    rng = random.Random(81)
    cyl("wood", (0, .1, 0), .23, .2, .2, 8, .035)
    cyl("gold", (0, .24, 0), .14, .11, .09, 8, .015)
    cyl("wood", (0, .95, 0), .085, .065, 1.4, 8)
    cyl("gold", (0, 1.63, 0), .11, .2, .1, 8, .015, tint=1.0)
    cyl("glow", (0, 1.83, 0), .14, .17, .32, 6, .02, tint=1.0, smooth=False)
    for k in range(3):
        a = TAU * (k + .25) / 3 + math.pi
        box("gold", (math.cos(a) * .17, 1.83, math.sin(a) * .17), (.035, .34, .035), 0, tint=1.0)
    cyl("gold", (0, 2.07, 0), .25, .05, .18, 6, .02, tint=1.0, smooth=False)
    ico("gold", (0, 2.17, 0), (.045, .045, .045), 1, 0, tint=1.0)
    done("lantern", (0, 1.4), .7)


def airship():
    global rng
    rng = random.Random(91)
    # envelope: long axis X, alternating stripes
    n, m_ = 16, 14
    cy = 2.0
    for stripe, mname in ((0, "ivory"), (1, "cloth")):
        bm = bmesh.new()
        cache = {}

        def vert(i, j):
            j %= n
            key = (i, j if 0 < i < m_ else 0)
            if key not in cache:
                t = -math.pi / 2 + math.pi * i / m_
                a = TAU * j / n
                r = math.cos(t) ** .9 if 0 < i < m_ else 0
                cache[key] = bm.verts.new((math.sin(t) * 4.2, cy + math.cos(a) * 1.85 * r, math.sin(a) * 1.85 * r))
            return cache[key]

        for j in range(n):
            if (j // 2) % 2 != stripe:
                continue
            for i in range(m_):
                q = [vert(i, j), vert(i + 1, j), vert(i + 1, j + 1), vert(i, j + 1)]
                u = []
                for v in q:
                    if v not in u:
                        u.append(v)
                bm.faces.new(u)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        finish(bm, mname, 1.0, True)
    cyl("gold", (4.28, cy, 0), .34, 0, .5, 10, r=(0, 0, -math.pi / 2), tint=1.0)
    for a in (0, math.pi / 2, math.pi, -math.pi / 2):
        # tail fins
        s = poly("cloth", [(-4.7, .55), (-2.7, .55), (-3.6, 2.0), (-4.7, 2.0)], .08, .16, .05)
        R = Matrix.Rotation(a, 4, "X")
        for v in s.data.vertices:
            v.co = R @ v.co + Vector((0, 0, cy))
    # gondola
    hull = [(-1.7, -.35), (-1.2, -1.05), (1.0, -1.05), (1.9, -.55), (1.9, -.25), (-1.7, -.25)]
    poly("wood", hull, .65, 1.3, .14, smooth=True)
    box("gold", (.1, -.25, 0), (3.75, .12, 1.4), .04, tint=1.0)
    for x in (-.9, -.2, .5, 1.2):
        cyl("gold", (x, -.64, .65), .17, .17, .07, 8, r=(math.pi / 2, 0, 0), tint=1.0)
        cyl("ivory", (x, -.64, .69), .11, .11, .03, 8, r=(math.pi / 2, 0, 0))
    for x in (-1.3, 1.3):
        for z in (-.55, .55):
            cyl("wood", (x, .08, z * 1.1), .04, .04, .85, 5, r=(z * .35, 0, 0))
    # propeller
    cyl("gold", (-1.95, -.65, 0), .12, .12, .55, 8, r=(0, 0, math.pi / 2), tint=1.0)
    for a in (0, TAU / 3, 2 * TAU / 3):
        box("ivory", (-2.22, -.65 + math.cos(a) * .36, math.sin(a) * .36), (.07, .66, .18), .03, r=(a, 0, 0))
    # pennant
    cyl("wood", (.3, 4.15, 0), .04, .04, .9, 5)
    poly("cloth", [(.3, 4.2), (.3, 4.6), (-.8, 4.4)], .02, .04)
    done("airship", (-1, 3), .7)


def finish_gate():
    global rng
    rng = random.Random(101)
    spring = 2.5
    for sx in (-1, 1):
        x = sx * 5.35
        box("stoneDark", (x, -3.2, 0), (1.0, 5.6, 1.0), .12, .02, tint=.75, taper=1.25)
        box("ivory", (x, .25, 0), (1.7, .9, 1.7), .12)
        box("gold", (x, .78, 0), (1.5, .18, 1.5), .05, tint=1.0)
        box("ivory", (x, 1.7, 0), (1.2, 1.7, 1.2), .12, tint=1.0)
        box("inlay", (x, 1.7, .61), (.34, 1.25, .08), .03, tint=1.0)
        box("gold", (x, 2.6, 0), (1.55, .3, 1.55), .07, tint=1.0)
        # flag spire outside the portal
        cyl("gold", (sx * 6.0, 4.0, 0), .07, .07, 3.0, 8, tint=1.0)
        ico("gold", (sx * 6.0, 5.55, 0), (.17, .17, .17), 1, 0, tint=1.0)
        a, b_ = sx * 6.05, sx * 7.65
        poly("inlay", [(a, 4.3), (b_, 4.85), (a, 5.4)], .04, .08)
    # arch bands: ivory core, gold rims, teal inner glow
    ring("ivory", (0, spring, 0), 4.68, .72, .9, 18, 0, math.pi, seg_gap=.006, bv=.06)
    ring("gold", (0, spring, 0), 5.36, .28, 1.15, 24, 0, math.pi, bv=0)
    ring("gold", (0, spring, 0), 4.5, .2, 1.1, 24, 0, math.pi)
    ring("inlay", (0, spring, .47), 4.9, .24, .1, 24, .04, math.pi - .04)
    for i in (1, 2, 3, 4, 6, 7, 8, 9):
        a = math.pi * i / 10
        cyl("gold", (math.cos(a) * 5.82, spring + math.sin(a) * 5.82, 0), .2, 0, .55, 4,
            r=(0, 0, a - math.pi / 2), tint=1.0, smooth=False)
    # emblem
    cy = 8.7
    box("gold", (0, 7.95, 0), (1.6, .5, 1.2), .12, tint=1.0, taper=.7)
    ring("gold", (0, cy, 0), 1.05, .35, .8, 24)
    cyl("inlay", (0, cy, 0), 1.1, 1.1, .5, 24, r=(math.pi / 2, 0, 0), tint=1.0)
    poly("gold", star_pts(0, cy, .95, .42), .45, .2, .05, smooth=True)
    for k in range(8):
        a = TAU * k / 8 + TAU / 16
        if math.sin(a) < -.7:
            continue
        cyl("gold", (math.cos(a) * 1.65, cy + math.sin(a) * 1.65, 0), .2, 0, .6, 4,
            r=(0, 0, a - math.pi / 2), tint=1.0, smooth=False)
    done("finish_gate", (-4, 6), .72)


road("road_slab", False)
road("road_slab_b", True)
road_edge()
hurdle()
gate()
pillar()
orb()
arch()
column("column", 7.0, False)
column("column_broken", 3.5, True)
isle_a()
isle_b()
isle_c()
lantern()
airship()
finish_gate()

os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, export_apply=True,
                          export_normals=True, export_texcoords=False, export_vertex_color="ACTIVE",
                          export_animations=False, export_cameras=False, export_lights=False)
print("EXPORTED", OUT)
